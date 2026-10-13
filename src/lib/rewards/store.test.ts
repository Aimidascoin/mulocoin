import { describe, expect, it } from "vitest";
import { rewardKeys } from "@/lib/rewards/store";

describe("rewards store keys", () => {
  it("namespaces every key under mulo:rewards:", () => {
    const keys = [
      rewardKeys.balance("W"),
      rewardKeys.earnedToday("W", "2026-10-13"),
      rewardKeys.claim("W", "daily-checkin", "2026-10-13"),
      rewardKeys.pool("2026-10-13"),
      rewardKeys.everClaimed("W"),
      rewardKeys.referrerOf("W"),
      rewardKeys.proof("SIG"),
      rewardKeys.nonce("abc"),
      rewardKeys.issuedTotal(),
      rewardKeys.feed(),
    ];
    for (const key of keys) {
      expect(key.startsWith("mulo:rewards:")).toBe(true);
    }
  });

  it("normalizes wallet casing so one wallet maps to one ledger entry", () => {
    const mixed = "7GtSarEHjTJ6RC7L2bYfkNr5SXMBy98Kp7fr971apEPG";
    expect(rewardKeys.balance(mixed)).toBe(rewardKeys.balance(mixed.toLowerCase()));
    expect(rewardKeys.earnedToday(mixed, "2026-10-13")).toBe(
      rewardKeys.earnedToday(mixed.toUpperCase(), "2026-10-13")
    );
  });

  it("scopes daily claims by day and once claims globally", () => {
    expect(rewardKeys.claim("w", "daily-checkin", "2026-10-13")).not.toBe(
      rewardKeys.claim("w", "daily-checkin", "2026-10-14")
    );
    expect(rewardKeys.claim("w", "first-buy", "once")).toContain(":once");
  });
});
