import { describe, expect, it } from "vitest";
import {
  buildRecommendation,
  isEligibleForRecommendation,
  namedRankings,
  profileScore,
  PROFILE_WEIGHTS,
  rankValidators,
} from "./ranking";
import type { ValidatorRawData } from "./types";

const NOW = 1_700_000_000_000;
const ctx = { networkStakeLamports: 400_000_000_000_000, now: NOW };

function validator(
  votePubkey: string,
  overrides: Partial<ValidatorRawData> = {}
): ValidatorRawData {
  return {
    votePubkey,
    nodePubkey: "Node1111111111111111111111111111111111111111",
    name: votePubkey.slice(0, 6),
    commission: 5,
    activatedStakeLamports: 10_000_000_000,
    epochCredits: [[100, 431_000, 0]],
    lastVote: 1,
    epochVoteAccount: true,
    delinquent: false,
    uptimePct: 99.9,
    skipRatePct: 1,
    estimatedApyPct: 7,
    dataFreshnessMs: 1_000,
    source: "rpc+stakewiz",
    sources: ["rpc", "stakewiz"],
    ...overrides,
  };
}

const A = "VoteAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA1";
const B = "VoteBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBB2";
const C = "VoteCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCC3";

describe("SOLMINER ranking engine", () => {
  it("every profile weights sum to 100", () => {
    for (const weights of Object.values(PROFILE_WEIGHTS)) {
      const sum = Object.values(weights).reduce((a, b) => a + b, 0);
      expect(sum).toBe(100);
    }
  });

  it("profile scoring is bounded 0..100 and deterministic", () => {
    const normalized = {
      reliability: 1,
      voting: 1,
      rewards: 1,
      commission: 1,
      consistency: 1,
      decentralisation: 1,
      operational: 1,
    };
    expect(profileScore(normalized, "BALANCED")).toBe(100);
    expect(profileScore(normalized, "CONSERVATIVE")).toBe(100);
    expect(
      profileScore(
        { ...normalized, reliability: 0 },
        "CONSERVATIVE"
      )
    ).toBeLessThan(100);
  });

  it("excludes delinquent, zero-stake and invalid validators", () => {
    expect(isEligibleForRecommendation(validator(A))).toBe(true);
    expect(
      isEligibleForRecommendation(validator(A, { delinquent: true }))
    ).toBe(false);
    expect(
      isEligibleForRecommendation(validator(A, { activatedStakeLamports: 0 }))
    ).toBe(false);
    expect(
      isEligibleForRecommendation(validator(A, { epochVoteAccount: false }))
    ).toBe(false);
    expect(
      isEligibleForRecommendation(validator(A, { commission: 150 }))
    ).toBe(false);
  });

  it("ranks by base methodology and assigns sequential ranks", () => {
    const rows = rankValidators(
      [
        validator(A, { uptimePct: 98, skipRatePct: 5 }),
        validator(B, { uptimePct: 99.99, skipRatePct: 0.1 }),
        validator(C, { uptimePct: 99.5, skipRatePct: 1 }),
      ],
      ctx
    );
    expect(rows.map((r) => r.rank)).toEqual([1, 2, 3]);
    expect(rows[0].validator.votePubkey).toBe(B);
  });

  it("never recommends a delinquent validator even with 0% commission", () => {
    const rec = buildRecommendation(
      [
        validator(A, { commission: 0, delinquent: true, uptimePct: 99.99 }),
        validator(B, { commission: 5, uptimePct: 99.9 }),
      ],
      "REWARD_FOCUSED",
      ctx,
      { dataSource: "test", stale: false, now: NOW }
    );
    expect(rec.primary?.validator.votePubkey).toBe(B);
  });

  it("returns null primary when nothing is eligible", () => {
    const rec = buildRecommendation(
      [validator(A, { delinquent: true })],
      "BALANCED",
      ctx,
      { dataSource: "test", stale: false, now: NOW }
    );
    expect(rec.primary).toBeNull();
    expect(rec.alternatives).toEqual([]);
    expect(rec.explanation).toMatch(/no eligible validator/i);
  });

  it("changes the winner when the profile changes", () => {
    const validators = [
      // Reliable but expensive.
      validator(A, { uptimePct: 100, skipRatePct: 0, commission: 10 }),
      // Cheaper, still eligible, materially less reliable.
      validator(B, { uptimePct: 95, skipRatePct: 10, commission: 0 }),
      // Expensive and less reliable.
      validator(C, { uptimePct: 95, skipRatePct: 10, commission: 30 }),
    ];
    const conservative = buildRecommendation(validators, "CONSERVATIVE", ctx, {
      dataSource: "test",
      stale: false,
      now: NOW,
    });
    const reward = buildRecommendation(validators, "REWARD_FOCUSED", ctx, {
      dataSource: "test",
      stale: false,
      now: NOW,
    });
    expect(conservative.primary?.validator.votePubkey).toBe(A);
    expect(reward.primary?.validator.votePubkey).toBe(B);
  });

  it("always returns up to two alternatives and a comparison set", () => {
    const rec = buildRecommendation(
      [validator(A), validator(B), validator(C), validator(A + "x")],
      "BALANCED",
      ctx,
      { dataSource: "test", stale: false, now: NOW }
    );
    expect(rec.alternatives.length).toBe(2);
    expect(rec.comparison.length).toBe(3);
    expect(rec.meta.eligible).toBe(4);
    expect(rec.meta.validatorsAnalysed).toBe(4);
  });

  it("produces named rankings including best zero commission", () => {
    const rankings = namedRankings(
      [
        validator(A, { commission: 10, uptimePct: 99.99 }),
        validator(B, { commission: 0, uptimePct: 99.9 }),
        validator(C, { commission: 5, uptimePct: 98 }),
      ],
      ctx
    );
    expect(rankings.best_overall?.votePubkey).toBeTruthy();
    expect(rankings.best_zero_commission?.votePubkey).toBe(B);
    expect(rankings.best_net_rewards?.votePubkey).toBeTruthy();
  });

  it("returns null rankings when no validator is eligible", () => {
    const rankings = namedRankings(
      [validator(A, { delinquent: true })],
      ctx
    );
    expect(rankings.best_overall).toBeNull();
    expect(rankings.best_zero_commission).toBeNull();
  });
});
