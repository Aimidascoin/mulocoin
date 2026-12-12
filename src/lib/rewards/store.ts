import { assertServerOnly } from "@/lib/server-safe";
import { resolveRedisConfig } from "@/lib/redis-rest";

assertServerOnly();

/**
 * Minimal Upstash Redis client over the REST API (plain fetch, zero new
 * dependencies). Serverless-safe: no persistent connections.
 *
 * Required env (server only): one complete credential pair, resolved by
 * `resolveRedisConfig` in `@/lib/redis-rest` —
 *   UPSTASH_REDIS_REST_URL   e.g. https://xxx.upstash.io  (manual setup), or
 *   KV_REST_API_URL / KV_REST_API_TOKEN                    (Vercel
 *     Marketplace Upstash install)
 *
 * Every route degrades to `{ configured: false }` (HTTP 503 with
 * status "not-configured") when the env is missing, so the site ships and
 * the rewards terminal shows an honest "opening soon" state until the
 * operator provisions the ledger (Vercel Marketplace -> Upstash).
 */

const PREFIX = "mulo:rewards:";

interface StoreConfig {
  configured: true;
  base: string;
  token: string;
}

type StoreState = StoreConfig | { configured: false };

function config(): StoreState {
  const redis = resolveRedisConfig();
  if (!redis) return { configured: false };
  return { configured: true, base: redis.base, token: redis.token };
}

export function rewardsConfigured(): boolean {
  return config().configured;
}

interface UpstashResponse {
  result?: unknown;
  error?: string;
}

async function call(path: string): Promise<unknown> {
  const state = config();
  if (!state.configured) {
    throw new Error("Rewards ledger is not configured.");
  }
  const res = await fetch(`${state.base}/${path}`, {
    headers: { Authorization: `Bearer ${state.token}` },
    cache: "no-store",
  });
  if (!res.ok) {
    throw new Error(`Rewards ledger request failed (${res.status}).`);
  }
  const json = (await res.json().catch(() => null)) as UpstashResponse | null;
  if (!json || typeof json.error === "string") {
    throw new Error(json?.error ?? "Rewards ledger returned an error.");
  }
  return json.result ?? null;
}

function enc(value: string): string {
  return encodeURIComponent(value);
}

const k = (parts: string): string => `${PREFIX}${parts}`;

/** Keys (single place so routes and tests agree). */
export const rewardKeys = {
  balance: (wallet: string) => k(`bal:${wallet.toLowerCase()}`),
  earnedToday: (wallet: string, day: string) => k(`earned:${wallet.toLowerCase()}:${day}`),
  claim: (wallet: string, questId: string, scope: string) =>
    k(`claim:${wallet.toLowerCase()}:${questId}:${scope}`),
  pool: (day: string) => k(`pool:${day}`),
  everClaimed: (wallet: string) => k(`ever:${wallet.toLowerCase()}`),
  referrerOf: (wallet: string) => k(`ref:${wallet.toLowerCase()}`),
  /** Binds a buy-tx proof signature to the wallet that first submitted it. */
  proof: (signature: string) => k(`proof:${signature.toLowerCase()}`),
  /** Lifetime points issued (quests + referrals). */
  issuedTotal: () => k(`issued-total`),
  /** Rolling public payout feed (newest first, trimmed). */
  feed: () => k(`feed`),
  /** A single redemption record by id. */
  redeem: (id: string) => k(`redeem:${id}`),
  /** Ids of all redemptions, newest first. */
  redeemList: () => k(`redeem-list`),
  /** The one open (unpaid, uncancelled) redemption id per wallet, if any. */
  redeemOpen: (wallet: string) => k(`redeem-open:${wallet.toLowerCase()}`),
  /** Lifetime MULO base units paid out through redemptions. */
  redeemedTotal: () => k(`redeemed-total`),
  nonce: (hash: string) => k(`nonce:${hash}`),
};

const DAY_SECONDS = 24 * 60 * 60;

export async function getNumber(key: string): Promise<number> {
  const result = await call(`get/${enc(key)}`);
  if (result === null || result === undefined) return 0;
  const n = Number(result);
  return Number.isFinite(n) ? n : 0;
}

export async function getString(key: string): Promise<string | null> {
  const result = await call(`get/${enc(key)}`);
  if (result === null || result === undefined) return null;
  return String(result);
}

/** SET key value NX EX seconds. Returns true when this caller won the race. */
export async function setNX(key: string, value: string, exSeconds: number): Promise<boolean> {
  const result = await call(`set/${enc(key)}/${enc(value)}/EX/${exSeconds}/NX`);
  return result === "OK";
}

export async function incrBy(key: string, amount: number): Promise<number> {
  const result = await call(`incrby/${enc(key)}/${amount}`);
  return Number(result);
}

export async function decrBy(key: string, amount: number): Promise<number> {
  const result = await call(`decrby/${enc(key)}/${amount}`);
  return Number(result);
}

export async function expire(key: string, seconds: number): Promise<void> {
  await call(`expire/${enc(key)}/${seconds}`);
}

export async function del(key: string): Promise<void> {
  await call(`del/${enc(key)}`);
}

export async function getJson<T>(key: string): Promise<T | null> {
  const raw = await getString(key);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

export async function setJson(key: string, value: unknown, exSeconds: number): Promise<void> {
  await call(`set/${enc(key)}/${enc(JSON.stringify(value))}/EX/${exSeconds}`);
}

export type RedemptionStatus = "pending" | "paid" | "cancelled";

export interface RedemptionRecord {
  id: string;
  wallet: string;
  points: number;
  /** MULO base units as a decimal string (JSON-safe). */
  muloBaseUnits: string;
  status: RedemptionStatus;
  ts: number;
  paidSig?: string;
  /** sha256 of the prepared message bytes; submit must present the same message. */
  messageHash?: string;
  sourceAta?: string;
  destAta?: string;
}

/** Newest redemption ids kept in the redeem list window (records live longer). */
export const REDEEM_KEEP = 100;
const REDEEM_EX_SECONDS = 365 * DAY_SECONDS;

export function newRedemptionId(day: string, randHex: string): string {
  return `R-${day.replaceAll("-", "")}-${randHex}`;
}

export async function pushRedemption(record: RedemptionRecord): Promise<void> {
  await setJson(rewardKeys.redeem(record.id), record, REDEEM_EX_SECONDS);
  await call(`lpush/${enc(rewardKeys.redeemList())}/${enc(record.id)}`);
  await call(`ltrim/${enc(rewardKeys.redeemList())}/0/${REDEEM_KEEP - 1}`);
  await expire(rewardKeys.redeemList(), REDEEM_EX_SECONDS);
}

export async function listRedemptionIds(limit = 50): Promise<string[]> {
  const result = await call(`lrange/${enc(rewardKeys.redeemList())}/0/${limit - 1}`);
  if (!Array.isArray(result)) return [];
  return result.map((v) => String(v));
}

export interface FeedEntry {
  wallet: string;
  quest: string;
  points: number;
  ts: number;
}

const FEED_KEEP = 50;
const FEED_EX_SECONDS = 30 * DAY_SECONDS;

/** Push a payout to the public feed (newest first, trimmed, expiring). */
export async function pushFeed(entry: FeedEntry): Promise<void> {
  const key = rewardKeys.feed();
  await call(`lpush/${enc(key)}/${enc(JSON.stringify(entry))}`);
  await call(`ltrim/${enc(key)}/0/${FEED_KEEP - 1}`);
  await expire(key, FEED_EX_SECONDS);
}

export async function readFeed(limit = 20): Promise<FeedEntry[]> {
  const result = await call(`lrange/${enc(rewardKeys.feed())}/0/${limit - 1}`);
  if (!Array.isArray(result)) return [];
  const entries: FeedEntry[] = [];
  for (const raw of result) {
    try {
      const parsed = JSON.parse(String(raw)) as Partial<FeedEntry>;
      if (
        typeof parsed.wallet === "string" &&
        typeof parsed.quest === "string" &&
        typeof parsed.points === "number" &&
        typeof parsed.ts === "number"
      ) {
        entries.push({ wallet: parsed.wallet, quest: parsed.quest, points: parsed.points, ts: parsed.ts });
      }
    } catch {
      // Skip malformed entries.
    }
  }
  return entries;
}

/**
 * Consume `points` from today's global pool. Rolls back when the pool would
 * exceed `cap` and reports whether the award may proceed. (Two-step with
 * rollback; the race window is negligible for a points ledger.)
 */
export async function consumePool(day: string, points: number, cap: number): Promise<boolean> {
  const key = rewardKeys.pool(day);
  const used = await incrBy(key, points);
  await expire(key, 2 * DAY_SECONDS);
  if (used > cap) {
    await decrBy(key, points);
    return false;
  }
  return true;
}
