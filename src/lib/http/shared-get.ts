/**
 * Collapse identical in-flight GETs into one network request.
 *
 * Several widgets poll the same read-only endpoint at the same moment (for
 * example `useBondingCurve` is mounted by the hero, the bonding-curve card,
 * the graduation alert, the live strip and the trust receipt). Without
 * sharing, a cold edge cache turns every duplicate into its own serverless
 * invocation. Entries are dropped as soon as the request settles, so this
 * never serves a stale body — it only joins requests that overlap in time.
 */
const inFlight = new Map<string, Promise<Response>>();

function cloneResponse(res: Response): Response {
  // Test doubles often return a minimal `{ ok, json }` object rather than a
  // real Response; only the real one can be cloned.
  return typeof res.clone === "function" ? res.clone() : res;
}

export function sharedGet(url: string): Promise<Response> {
  // Server-side callers must never share a response across requests.
  if (typeof window === "undefined") return fetch(url);

  const existing = inFlight.get(url);
  if (existing) return existing.then(cloneResponse);

  const request = fetch(url);
  inFlight.set(url, request);
  const clear = () => {
    if (inFlight.get(url) === request) inFlight.delete(url);
  };
  // `then` (not `finally`) so a rejection is observed here and the caller's
  // own catch still sees it.
  void request.then(clear, clear);
  return request.then(cloneResponse);
}
