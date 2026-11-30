import { describe, expect, it } from "vitest";
import {
  checkRateLimit,
  createMemoryRateLimitStore,
  rateLimitTierForPath,
} from "./rate-limit";

describe("checkRateLimit", () => {
  it("allows requests below the limit and counts them", () => {
    const store = createMemoryRateLimitStore();
    const first = checkRateLimit(store, "ip", 3, 60_000, 0);
    expect(first).toMatchObject({ allowed: true, remaining: 2 });
    expect(checkRateLimit(store, "ip", 3, 60_000, 1)).toMatchObject({
      allowed: true,
      remaining: 1,
    });
    expect(checkRateLimit(store, "ip", 3, 60_000, 2)).toMatchObject({
      allowed: true,
      remaining: 0,
    });
  });

  it("blocks the next request and reports a retry delay", () => {
    const store = createMemoryRateLimitStore();
    for (let t = 0; t < 3; t += 1) checkRateLimit(store, "ip", 3, 60_000, t);
    const blocked = checkRateLimit(store, "ip", 3, 60_000, 4);
    expect(blocked.allowed).toBe(false);
    expect(blocked.retryAfterSeconds).toBe(60);
    expect(checkRateLimit(store, "ip", 3, 60_000, 60_000).allowed).toBe(true);
  });

  it("tracks keys independently", () => {
    const store = createMemoryRateLimitStore();
    checkRateLimit(store, "a", 1, 60_000, 0);
    expect(checkRateLimit(store, "a", 1, 60_000, 1).allowed).toBe(false);
    expect(checkRateLimit(store, "b", 1, 60_000, 1).allowed).toBe(true);
  });

  it("rejects invalid configuration", () => {
    const store = createMemoryRateLimitStore();
    expect(() => checkRateLimit(store, "ip", 0, 60_000, 0)).toThrow();
    expect(() => checkRateLimit(store, "ip", 3, 0, 0)).toThrow();
  });
});

describe("rateLimitTierForPath", () => {
  it("does not limit health, config or authenticated control routes", () => {
    for (const path of ["/", "/staking", "/api/health", "/api/config", "/api/ai/cron", "/api/ai/admin"]) {
      expect(rateLimitTierForPath(path)).toBeNull();
    }
  });

  it("uses the write tier for state-changing endpoints", () => {
    expect(rateLimitTierForPath("/api/staking/delegate/prepare")?.name).toBe("write");
    expect(rateLimitTierForPath("/api/rewards/claim")?.name).toBe("write");
  });

  it("uses the expensive tier for RPC-backed reads", () => {
    expect(rateLimitTierForPath("/api/ai/recommendation")?.name).toBe("expensive");
    expect(rateLimitTierForPath("/api/market/history")?.name).toBe("expensive");
  });

  it("uses the standard tier for ordinary public APIs", () => {
    expect(rateLimitTierForPath("/api/market")?.name).toBe("read");
    expect(rateLimitTierForPath("/api/wallet/abc")?.name).toBe("read");
  });
});
