/**
 * Dependency-free fixed-window rate limiter.
 *
 * Used by `proxy.ts` (Next.js 16's Edge Proxy) before public API routes run.
 * The store is pluggable so the limiter logic is deterministic and testable;
 * the default store is per-instance and in-memory (see SECURITY.md for the
 * serverless caveat).
 */

export interface RateWindow {
  count: number;
  resetAt: number;
}

export interface RateLimitStore {
  get(key: string): RateWindow | undefined;
  set(key: string, window: RateWindow): void;
  delete(key: string): void;
}

export interface RateLimitResult {
  allowed: boolean;
  limit: number;
  remaining: number;
  retryAfterSeconds: number;
}

/** Keep the in-memory store bounded even under a scattered IP flood. */
const MAX_TRACKED_KEYS = 10_000;

export function createMemoryRateLimitStore(): RateLimitStore {
  const entries = new Map<string, RateWindow>();
  return {
    get: (key) => entries.get(key),
    set: (key, window) => {
      if (entries.size >= MAX_TRACKED_KEYS) {
        for (const [existingKey, value] of entries) {
          if (value.resetAt <= Date.now()) entries.delete(existingKey);
        }
      }
      entries.set(key, window);
    },
    delete: (key) => {
      entries.delete(key);
    },
  };
}

export function checkRateLimit(
  store: RateLimitStore,
  key: string,
  limit: number,
  windowMs: number,
  now: number = Date.now()
): RateLimitResult {
  if (!Number.isFinite(limit) || limit <= 0) {
    throw new Error("Rate limit must be a positive number.");
  }
  if (!Number.isFinite(windowMs) || windowMs <= 0) {
    throw new Error("Rate limit window must be a positive number.");
  }

  const current = store.get(key);
  if (!current || now >= current.resetAt) {
    store.set(key, { count: 1, resetAt: now + windowMs });
    return { allowed: true, limit, remaining: limit - 1, retryAfterSeconds: 0 };
  }
  if (current.count >= limit) {
    return {
      allowed: false,
      limit,
      remaining: 0,
      retryAfterSeconds: Math.max(1, Math.ceil((current.resetAt - now) / 1000)),
    };
  }

  const count = current.count + 1;
  store.set(key, { count, resetAt: current.resetAt });
  return {
    allowed: true,
    limit,
    remaining: Math.max(0, limit - count),
    retryAfterSeconds: 0,
  };
}

export interface RateLimitTier {
  name: string;
  limit: number;
  windowMs: number;
}

const STANDARD_READ: RateLimitTier = { name: "read", limit: 120, windowMs: 60_000 };
const EXPENSIVE_READ: RateLimitTier = { name: "expensive", limit: 60, windowMs: 60_000 };
const WRITE: RateLimitTier = { name: "write", limit: 30, windowMs: 60_000 };

const EXPENSIVE_PREFIXES = [
  "/api/ai/",
  "/api/market/history",
  "/api/analytics",
  "/api/liquid-staking/deposits",
  "/api/liquid-staking/compare",
];

const WRITE_PATHS = new Set([
  "/api/staking/delegate/prepare",
  "/api/trade/prepare",
  "/api/rewards/claim",
  "/api/rewards/nonce",
  "/api/rewards/redeem/request",
  "/api/rewards/redeem/prepare",
  "/api/rewards/redeem/submit",
  "/api/rewards/redeem/refund",
  "/api/admin/nonce",
]);

/**
 * Returns the tier for a path, or null for endpoints that must not be limited
 * (health checks, authenticated cron/monitoring, static metadata).
 */
export function rateLimitTierForPath(pathname: string): RateLimitTier | null {
  if (!pathname.startsWith("/api/")) return null;
  if (
    pathname === "/api/ai/cron" ||
    pathname === "/api/ai/monitor" ||
    pathname === "/api/ai/admin" ||
    pathname === "/api/health" ||
    pathname === "/api/config"
  ) {
    return null;
  }
  if (WRITE_PATHS.has(pathname)) return WRITE;
  if (EXPENSIVE_PREFIXES.some((prefix) => pathname.startsWith(prefix))) {
    return EXPENSIVE_READ;
  }
  return STANDARD_READ;
}

/** Extract a best-effort client IP from forwarding headers. */
export function clientIpFromHeaders(
  headers: Pick<Headers, "get">
): string {
  const forwarded = headers.get("x-forwarded-for");
  const first = forwarded?.split(",")[0]?.trim();
  return first || headers.get("x-real-ip") || "unknown";
}
