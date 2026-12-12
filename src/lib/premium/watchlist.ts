/**
 * Premium watchlist helpers (pure logic).
 *
 * A watchlist is a per-wallet set of validator vote pubkeys whose
 * monitoring alerts surface in the Pro panel. Normalization is the single
 * validation funnel for both client-supplied lists and stored values:
 * only syntactically valid pubkeys, deduplicated, capped.
 */

export const WATCHLIST_MAX = 25;

const PUBKEY_RE = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;

export function normalizeWatchlist(input: unknown): string[] {
  if (!Array.isArray(input)) return [];
  const out: string[] = [];
  const seen = new Set<string>();
  for (const item of input) {
    if (typeof item !== "string") continue;
    const value = item.trim();
    if (!PUBKEY_RE.test(value) || seen.has(value)) continue;
    seen.add(value);
    out.push(value);
    if (out.length >= WATCHLIST_MAX) break;
  }
  return out;
}

export function toggleWatchlist(
  list: readonly string[],
  votePubkey: string
): string[] {
  const normalized = normalizeWatchlist([...list]);
  if (normalized.includes(votePubkey)) {
    return normalized.filter((v) => v !== votePubkey);
  }
  return normalizeWatchlist([...normalized, votePubkey]);
}

/** Set difference both ways — used to maintain the validator->watchers index. */
export function diffWatchlist(
  previous: readonly string[],
  next: readonly string[]
): { added: string[]; removed: string[] } {
  const prevSet = new Set(previous);
  const nextSet = new Set(next);
  return {
    added: [...nextSet].filter((v) => !prevSet.has(v)),
    removed: [...prevSet].filter((v) => !nextSet.has(v)),
  };
}

export function filterWatchlistAlerts<T extends { votePubkey: string }>(
  alerts: readonly T[],
  watchlist: readonly string[]
): T[] {
  if (watchlist.length === 0) return [];
  const watched = new Set(watchlist);
  return alerts.filter((a) => watched.has(a.votePubkey));
}
