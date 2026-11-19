/**
 * Small, framework-free helpers for the wallet connect path.
 *
 * They live outside the React component so the timing and connection checks
 * can be unit tested, and so the UI never adds human-scale latency on top of
 * the wallet's own approval step.
 */

/** Minimal live-view of an adapter's connection state. */
export interface ConnectedAdapterLike {
  connected: boolean;
  publicKey: unknown;
}

/**
 * A real session exists only when the adapter reports BOTH a connection and a
 * public key. A resolved `connect()` promise alone is not proof — some adapters
 * resolve without ever handing back an account.
 */
export function hasRealConnection(
  adapter: ConnectedAdapterLike | null | undefined
): boolean {
  return Boolean(adapter?.connected && adapter.publicKey);
}

/**
 * Poll `predicate` until it is true or the timeout elapses. Resolves with
 * whether it succeeded. The default interval is deliberately tiny: callers
 * use this only to bridge a React render, never to slow down a wallet approval.
 */
export function waitFor(
  predicate: () => boolean,
  timeoutMs: number,
  intervalMs = 10
): Promise<boolean> {
  return new Promise((resolve) => {
    const started = Date.now();
    const tick = () => {
      if (predicate()) return resolve(true);
      if (Date.now() - started >= timeoutMs) return resolve(false);
      setTimeout(tick, intervalMs);
    };
    tick();
  });
}
