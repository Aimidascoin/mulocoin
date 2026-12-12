import { describe, expect, it } from "vitest";

import {
  RECOMMENDATION_DEDUPE_MS,
  shouldAppendRecommendation,
} from "./recommendation-service";

const NOW = 1_800_000_000_000;

function rec(overrides: Partial<{
  profile: string;
  votePubkey: string;
  commission: number;
  timestamp: number;
}> = {}) {
  return {
    profile: "BALANCED",
    votePubkey: "VoteA",
    commission: 5,
    timestamp: NOW - 1000,
    ...overrides,
  };
}

const candidate = { profile: "BALANCED", votePubkey: "VoteA", commission: 5 };

describe("shouldAppendRecommendation", () => {
  it("appends when there is no prior record for the profile", () => {
    expect(shouldAppendRecommendation([], candidate, NOW)).toBe(true);
    expect(
      shouldAppendRecommendation([rec({ profile: "REWARD_FOCUSED" })], candidate, NOW)
    ).toBe(true);
  });

  it("skips an identical primary inside the dedupe window", () => {
    expect(shouldAppendRecommendation([rec()], candidate, NOW)).toBe(false);
  });

  it("appends again once the window has elapsed", () => {
    const stale = rec({ timestamp: NOW - RECOMMENDATION_DEDUPE_MS });
    expect(shouldAppendRecommendation([stale], candidate, NOW)).toBe(true);
  });

  it("appends when the primary validator changed", () => {
    expect(
      shouldAppendRecommendation([rec({ votePubkey: "VoteB" })], candidate, NOW)
    ).toBe(true);
  });

  it("appends when the primary commission changed", () => {
    expect(
      shouldAppendRecommendation([rec({ commission: 7 })], candidate, NOW)
    ).toBe(true);
  });

  it("matches on the latest record for the same profile, skipping others", () => {
    const latest = [
      rec({ profile: "REWARD_FOCUSED", timestamp: NOW - 10 }),
      rec({ timestamp: NOW - 1000 }),
    ];
    expect(shouldAppendRecommendation(latest, candidate, NOW)).toBe(false);
  });
});
