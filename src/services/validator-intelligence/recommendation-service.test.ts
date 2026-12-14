import { describe, expect, it } from "vitest";

import {
  RECOMMENDATION_DEDUPE_MS,
  shouldAppendRecommendation,
  stripSnapshotHistory,
  type RecommendationResult,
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

describe("stripSnapshotHistory", () => {
  function fakeResult(): RecommendationResult {
    const point = {
      timestamp: 1,
      uptimePct: null,
      skipRatePct: null,
      score: 80,
      commission: 5,
      activatedStakeLamports: 1,
    };
    const candidate = {
      validator: {
        votePubkey: "VoteA",
        commission: 5,
        snapshotHistory: [point],
      },
      score: { total: 90 },
      profileScore: 90,
      reasons: [],
    };
    return {
      primary: candidate,
      alternatives: [candidate],
      comparison: [candidate],
      warnings: [],
      historyCoverage: 1,
      sourceDivergence: {
        compared: 0,
        divergent: 0,
        rate: 0,
        maxDeltaPct: 0,
        coverage: 0,
        stakewizReturned: 0,
      },
    } as unknown as RecommendationResult;
  }

  it("removes snapshotHistory from every candidate without mutating the original", () => {
    const original = fakeResult();
    const stripped = stripSnapshotHistory(original);
    expect(stripped.primary?.validator.snapshotHistory).toBeUndefined();
    expect(stripped.alternatives[0].validator.snapshotHistory).toBeUndefined();
    expect(stripped.comparison[0].validator.snapshotHistory).toBeUndefined();
    expect(stripped.primary?.validator.votePubkey).toBe("VoteA");
    expect(original.primary?.validator.snapshotHistory).toHaveLength(1);
  });

  it("tolerates a null primary", () => {
    const empty = fakeResult();
    empty.primary = null;
    empty.alternatives = [];
    empty.comparison = [];
    const stripped = stripSnapshotHistory(empty);
    expect(stripped.primary).toBeNull();
    expect(stripped.alternatives).toEqual([]);
  });
});
