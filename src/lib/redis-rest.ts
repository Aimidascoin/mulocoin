/**
 * Minimal Upstash Redis REST client (plain fetch, no dependencies).
 *
 * Server-only. Uses the same credentials as the rewards ledger so no new
 * environment variables are required for the durable history store.
 */

import { assertServerOnly } from "@/lib/server-safe";

assertServerOnly();

interface RedisConfig {
  base: string;
  token: string;
}

function pair(
  env: { [key: string]: string | undefined },
  urlKey: string,
  tokenKey: string
): RedisConfig | null {
  const base = env[urlKey]?.trim().replace(/\/+$/, "");
  const token = env[tokenKey]?.trim();
  return base && token ? { base, token } : null;
}

/**
 * Resolve Redis credentials as a matched pair. Primary: the app's own
 * `UPSTASH_REDIS_REST_*` names (manual provisioning). Fallback: the
 * `KV_REST_API_*` pair the Vercel Marketplace Upstash install creates.
 * Pairs are never mixed across sources — a URL from one database with a
 * token from another would only fail auth at runtime. The marketplace's
 * `KV_REST_API_READ_ONLY_TOKEN` is deliberately unused: it cannot write.
 */
export function resolveRedisConfig(
  env: { [key: string]: string | undefined } = process.env
): RedisConfig | null {
  return (
    pair(env, "UPSTASH_REDIS_REST_URL", "UPSTASH_REDIS_REST_TOKEN") ??
    pair(env, "KV_REST_API_URL", "KV_REST_API_TOKEN")
  );
}

function config(): RedisConfig | null {
  return resolveRedisConfig();
}

export function redisConfigured(): boolean {
  return config() !== null;
}

export async function redisCommand(
  args: (string | number)[]
): Promise<unknown> {
  const cfg = config();
  if (!cfg) throw new Error("Redis is not configured.");
  const res = await fetch(cfg.base, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${cfg.token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(args),
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`Redis request failed (${res.status}).`);
  const json = (await res.json().catch(() => null)) as
    | { result?: unknown; error?: string }
    | null;
  if (!json || typeof json.error === "string") {
    throw new Error(json?.error ?? "Redis returned an error.");
  }
  return json.result ?? null;
}

export async function redisGet(key: string): Promise<string | null> {
  const value = await redisCommand(["GET", key]);
  return value === null || value === undefined ? null : String(value);
}

export async function redisSet(key: string, value: string): Promise<void> {
  await redisCommand(["SET", key, value]);
}

export async function redisDel(key: string): Promise<void> {
  await redisCommand(["DEL", key]);
}

/** Compare-and-set on an embedded `casVersion` field. Atomic via Lua. */
const CAS_SCRIPT = `
local raw = redis.call('GET', KEYS[1])
if not raw then
  if ARGV[2] == '0' then
    redis.call('SET', KEYS[1], ARGV[1]); return 1
  end
  return 0
end
local ok, doc = pcall(cjson.decode, raw)
if not ok or not doc then return 0 end
if (doc.casVersion or 0) == tonumber(ARGV[2]) then
  redis.call('SET', KEYS[1], ARGV[1]); return 1
end
return 0
`;

export async function redisCompareAndSet(
  key: string,
  value: string,
  expectedVersion: number
): Promise<boolean> {
  const result = await redisCommand([
    "EVAL",
    CAS_SCRIPT,
    "1",
    key,
    value,
    String(expectedVersion),
  ]);
  return result === 1 || result === "1";
}
