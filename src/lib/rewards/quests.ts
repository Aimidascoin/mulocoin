/**
 * MULO rewards quests: points now, MULO redemption after graduation.
 *
 * Pre-graduation the bonding curve holds almost no SOL, so liquid MULO
 * rewards would either be worthless dust or get dumped into the curve.
 * Points are off-chain liabilities against the treasury wallet and become
 * redeemable for MULO only once the graduation detector flips. Caps keep a
 * single farmer from draining a day's pool.
 *
 * This module is pure (no I/O) so both the API routes and vitest can use it.
 * (muloPerPoint reads an env var, which is process-global, not I/O.)
 */

import { MULOCOIN } from "@/lib/mulocoin";

export type QuestFrequency = "daily" | "once";
export type QuestVerify = "self" | "hold-mulo" | "buy-tx";

export interface QuestDef {
  id: string;
  title: string;
  description: string;
  /** Points awarded per successful claim. */
  points: number;
  frequency: QuestFrequency;
  verify: QuestVerify;
  /** Minimum MULO balance for hold-mulo quests. */
  minMulo?: number;
}

/** Max points the program pays out per UTC day (global pool). */
export const DAILY_POOL_CAP = 10_000;
/** Max points a single wallet can earn per UTC day. */
export const WALLET_DAILY_CAP = 500;
/** Points paid to a referrer when a referee completes their first claim. */
export const REFERRAL_POINTS = 200;

/**
 * Redemption rate: MULO per point after graduation. 1 point = 1 MULO means
 * the current 10k/day pool caps treasury outflow at 10k MULO/day (~460 days
 * of runway on today's 4.59M treasury). Overridable at deploy time via
 * REWARDS_MULO_PER_POINT; the live value is always reported by
 * /api/rewards/redemption so the UI never states a stale rate.
 */
export const MULO_PER_POINT_DEFAULT = 1;

export function muloPerPoint(): number {
  const raw = Number(process.env.REWARDS_MULO_PER_POINT ?? "");
  return Number.isFinite(raw) && raw > 0 ? raw : MULO_PER_POINT_DEFAULT;
}

export function muloBaseUnitsForPoints(points: number, rateMuloPerPoint: number): bigint {
  if (!Number.isFinite(points) || points <= 0) return BigInt(0);
  return BigInt(Math.floor(points * rateMuloPerPoint * 10 ** MULOCOIN.decimals));
}

export const QUESTS: QuestDef[] = [
  {
    id: "daily-checkin",
    title: "Daily check-in",
    description:
      "Open the rewards terminal and check in once per day. Proof of attention, nothing to dump.",
    points: 100,
    frequency: "daily",
    verify: "self",
  },
  {
    id: "hold-100k",
    title: "Hold 100K MULO",
    description:
      "Hold at least 100,000 MULO in the claiming wallet. Verified on-chain every claim, once per day.",
    points: 150,
    frequency: "daily",
    verify: "hold-mulo",
    minMulo: 100_000,
  },
  {
    id: "first-buy",
    title: "First buy",
    description:
      "Buy MULO on the bonding curve (any size) and submit the transaction signature as proof. One time only.",
    points: 300,
    frequency: "once",
    verify: "buy-tx",
  },
];

export function questById(id: string): QuestDef | null {
  return QUESTS.find((q) => q.id === id) ?? null;
}

/** UTC day string used to scope daily claims, e.g. "2026-10-13". */
export function utcDay(date: Date = new Date()): string {
  return date.toISOString().slice(0, 10);
}

/** Scope suffix for a claim key: the UTC day for daily quests, "once" otherwise. */
export function claimScope(quest: QuestDef, day: string): string {
  return quest.frequency === "daily" ? day : "once";
}

export interface AwardDecision {
  ok: boolean;
  reason?: string;
}

/**
 * Pure cap check shared by the claim route and tests: a wallet may not earn
 * more than WALLET_DAILY_CAP per day, and the global pool may not exceed
 * DAILY_POOL_CAP per day.
 */
export function canAward(input: {
  questPoints: number;
  walletEarnedToday: number;
  poolUsedToday: number;
}): AwardDecision {
  if (input.walletEarnedToday + input.questPoints > WALLET_DAILY_CAP) {
    return {
      ok: false,
      reason: `Daily wallet cap reached (${WALLET_DAILY_CAP} pts). Try again tomorrow.`,
    };
  }
  if (input.poolUsedToday + input.questPoints > DAILY_POOL_CAP) {
    return {
      ok: false,
      reason: `Today's rewards pool is exhausted (${DAILY_POOL_CAP} pts). Try again tomorrow.`,
    };
  }
  return { ok: true };
}
