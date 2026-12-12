/**
 * Premium watchlist storage (server-only).
 *
 * Per-wallet vote-pubkey lists in Redis (`mulo:premium:watchlist:<wallet>`),
 * sharing the intelligence/rewards credential pair via redis-rest (KV
 * fallback included). Returns null when Redis is not configured so routes
 * can answer 503 honestly instead of pretending to persist.
 */

import { assertServerOnly } from "@/lib/server-safe";
import { redisConfigured, redisGet, redisSet } from "@/lib/redis-rest";
import { normalizeWatchlist } from "@/lib/premium/watchlist";

assertServerOnly();

function watchlistKey(wallet: string): string {
  return `mulo:premium:watchlist:${wallet.toLowerCase()}`;
}

export async function getWatchlist(wallet: string): Promise<string[] | null> {
  if (!redisConfigured()) return null;
  try {
    const raw = await redisGet(watchlistKey(wallet));
    if (!raw) return [];
    return normalizeWatchlist(JSON.parse(raw));
  } catch {
    // Corrupt stored value reads as empty; next POST overwrites cleanly.
    return [];
  }
}

export async function setWatchlist(
  wallet: string,
  list: readonly string[]
): Promise<string[] | null> {
  if (!redisConfigured()) return null;
  const normalized = normalizeWatchlist([...list]);
  await redisSet(watchlistKey(wallet), JSON.stringify(normalized));
  return normalized;
}
