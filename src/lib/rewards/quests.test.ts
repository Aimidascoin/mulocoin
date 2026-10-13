import { describe, expect, it } from "vitest";
import {
  DAILY_POOL_CAP,
  QUESTS,
  WALLET_DAILY_CAP,
  canAward,
  claimScope,
  questById,
  utcDay,
} from "@/lib/rewards/quests";

describe("rewards quests", () => {
  it("resolves known quests and rejects unknown ids", () => {
    expect(questById("daily-checkin")?.points).toBe(100);
    expect(questById("hold-100k")?.minMulo).toBe(100_000);
    expect(questById("first-buy")?.frequency).toBe("once");
    expect(questById("nope")).toBeNull();
  });

  it("stays within the published emission budget", () => {
    const dailyTotal = QUESTS.filter((q) => q.frequency === "daily").reduce(
      (sum, q) => sum + q.points,
      0
    );
    expect(dailyTotal).toBeLessThanOrEqual(WALLET_DAILY_CAP);
    expect(WALLET_DAILY_CAP).toBe(500);
    expect(DAILY_POOL_CAP).toBe(10_000);
  });

  it("formats the UTC day as YYYY-MM-DD", () => {
    expect(utcDay(new Date("2026-10-13T23:59:59Z"))).toBe("2026-10-13");
    expect(utcDay()).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  it("scopes daily quests by day and once quests globally", () => {
    const daily = questById("daily-checkin");
    const once = questById("first-buy");
    if (!daily || !once) throw new Error("quests missing");
    expect(claimScope(daily, "2026-10-13")).toBe("2026-10-13");
    expect(claimScope(once, "2026-10-13")).toBe("once");
  });

  it("approves awards inside both caps", () => {
    expect(canAward({ questPoints: 100, walletEarnedToday: 0, poolUsedToday: 0 }).ok).toBe(true);
    expect(
      canAward({ questPoints: 100, walletEarnedToday: 400, poolUsedToday: 0 }).ok
    ).toBe(true);
  });

  it("rejects awards that would breach the wallet cap", () => {
    const decision = canAward({ questPoints: 300, walletEarnedToday: 300, poolUsedToday: 0 });
    expect(decision.ok).toBe(false);
    expect(decision.reason).toMatch(/wallet cap/i);
  });

  it("rejects awards that would breach the pool cap", () => {
    const decision = canAward({ questPoints: 100, walletEarnedToday: 0, poolUsedToday: 9_950 });
    expect(decision.ok).toBe(false);
    expect(decision.reason).toMatch(/pool/i);
  });
});
