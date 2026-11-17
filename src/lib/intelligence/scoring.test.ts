import { describe, expect, it } from "vitest";
import {
  deriveSkipRatePct,
  estimateNetApyPct,
  scoreValidator,
  STALE_DATA_MS,
} from "./scoring";
import {
  SCORE_WEIGHTS,
  SCORING_METHODOLOGY_VERSION,
  type ValidatorRawData,
} from "./types";

const NOW = 1_700_000_000_000;

function base(overrides: Partial<ValidatorRawData> = {}): ValidatorRawData {
  return {
    votePubkey: "Vote111111111111111111111111111111111111111",
    nodePubkey: "Node111111111111111111111111111111111111111",
    name: "Test Validator",
    commission: 0,
    activatedStakeLamports: 1_000_000_000_000,
    epochCredits: [
      [100, 1_000_000, 500_000],
      [101, 1_500_000, 1_000_000],
    ],
    lastVote: 123,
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

const ctx = { networkStakeLamports: 400_000_000_000_000, now: NOW };

describe("SOLMINER score methodology", () => {
  it("weights sum to exactly 100 points", () => {
    const sum = Object.values(SCORE_WEIGHTS).reduce((a, b) => a + b, 0);
    expect(sum).toBe(100);
  });

  it("is deterministic for identical inputs", () => {
    const a = scoreValidator(base(), ctx);
    const b = scoreValidator(base(), ctx);
    expect(a).toEqual(b);
  });

  it("stamps the methodology version on every score", () => {
    expect(scoreValidator(base(), ctx).methodologyVersion).toBe(
      SCORING_METHODOLOGY_VERSION
    );
  });

  it("keeps the total within 0..100 and equals the category sum", () => {
    const score = scoreValidator(base(), ctx);
    expect(score.total).toBeGreaterThanOrEqual(0);
    expect(score.total).toBeLessThanOrEqual(100);
    const sum =
      Math.round(
        Object.values(score.breakdown).reduce((a, b) => a + b, 0) * 100
      ) / 100;
    expect(score.total).toBeCloseTo(sum, 2);
  });

  it("does not flag a healthy, high-scoring validator as HIGH risk", () => {
    const healthy = scoreValidator(base(), ctx);
    expect(healthy.confidence).toBe("HIGH");
    expect(healthy.risk).toBe("LOW");
  });

  it("flags HIGH risk only for the actual skip rate, not vote success", () => {
    const mediumConfidence = scoreValidator(
      base({
        epochCredits: null,
        uptimePct: null,
        estimatedApyPct: null,
        skipRatePct: 1,
      }),
      ctx
    );
    expect(mediumConfidence.confidence).toBe("MEDIUM");
    expect(mediumConfidence.risk).toBe("MEDIUM");

    const highSkip = scoreValidator(base({ skipRatePct: 15 }), ctx);
    expect(highSkip.risk).toBe("HIGH");
  });

  it("zeros reliability and flags HIGH risk for delinquent validators", () => {
    const score = scoreValidator(base({ delinquent: true }), ctx);
    expect(score.breakdown.reliability).toBe(0);
    expect(score.risk).toBe("HIGH");
    expect(score.warnings.join(" ")).toMatch(/delinquent/i);
  });

  it("does not rank a zero-commission validator above a failing one", () => {
    const reliable = scoreValidator(base({ commission: 5 }), ctx);
    const delinquent = scoreValidator(
      base({ commission: 0, delinquent: true }),
      ctx
    );
    expect(reliable.total).toBeGreaterThan(delinquent.total);
  });

  it("penalises higher commission without inventing data", () => {
    const low = scoreValidator(base({ commission: 0 }), ctx);
    const high = scoreValidator(base({ commission: 25 }), ctx);
    expect(low.breakdown.commission).toBeGreaterThan(high.breakdown.commission);
    expect(low.breakdown.rewards).toBeGreaterThan(high.breakdown.rewards);
  });

  it("applies commission to net APY exactly once", () => {
    const score = scoreValidator(
      base({ commission: 10, estimatedApyPct: 8 }),
      ctx
    );
    expect(score.inputs.grossApyPct).toBeCloseTo(8, 2);
    expect(score.inputs.netApyPct).toBeCloseTo(7.2, 2);
  });

  it("drops confidence when critical evidence is missing", () => {
    const rich = scoreValidator(base(), ctx);
    const poor = scoreValidator(
      base({
        epochCredits: null,
        uptimePct: null,
        skipRatePct: null,
        estimatedApyPct: null,
        dataFreshnessMs: null,
        commissionHistory: null,
        snapshotHistory: null,
      }),
      ctx
    );
    expect(rich.confidence).toBe("HIGH");
    expect(poor.confidence).toBe("LOW");
  });

  it("caps confidence at MEDIUM when evidence is stale", () => {
    const stale = scoreValidator(
      base({ dataFreshnessMs: STALE_DATA_MS + 1 }),
      ctx
    );
    expect(stale.confidence).toBe("MEDIUM");
    expect(stale.warnings.join(" ")).toMatch(/older than 24 hours/i);
  });

  it("treats missing history as neutral, not as a perfect record", () => {
    const noHistory = scoreValidator(base(), ctx);
    expect(noHistory.inputs.hasHistory).toBe(false);
    expect(noHistory.normalized.consistency).toBe(0.6);
    expect(noHistory.warnings.join(" ")).toMatch(/historical snapshots/i);
  });

  it("rewards decentralisation for smaller relative stake", () => {
    const small = scoreValidator(
      base({ activatedStakeLamports: 1_000_000_000 }),
      ctx
    );
    const huge = scoreValidator(
      base({ activatedStakeLamports: 40_000_000_000_000 }),
      ctx
    );
    expect(small.breakdown.decentralisation).toBeGreaterThanOrEqual(
      huge.breakdown.decentralisation
    );
  });

  it("derives skip rate from epoch credits and clamps to 0..100", () => {
    expect(deriveSkipRatePct(null)).toBeNull();
    const perfect = deriveSkipRatePct([[1, 432_000, 0]]);
    expect(perfect).toBe(0);
    const half = deriveSkipRatePct([[1, 216_000, 0]]);
    expect(half).toBeCloseTo(50, 2);
    const over = deriveSkipRatePct([[1, 999_999_999, 0]]);
    expect(over).toBe(0);
  });

  it("computes net APY from gross with clamping", () => {
    expect(estimateNetApyPct(7, 0)).toBe(7);
    expect(estimateNetApyPct(7, 10)).toBeCloseTo(6.3, 6);
    expect(estimateNetApyPct(7, 100)).toBe(0);
    expect(estimateNetApyPct(7, -20)).toBe(7);
  });

  it("never lets exotic external fields change the score", () => {
    const plain = scoreValidator(base(), ctx);
    const withExternal = scoreValidator(
      base({
        // Simulate junk fields a third-party score might add.
        ...({
          stakewizScore: 99,
          validatorsAppScore: 99,
          externalRank: 1,
        } as unknown as Partial<ValidatorRawData>),
      }),
      ctx
    );
    expect(withExternal.total).toBe(plain.total);
  });
});
