import { describe, expect, it } from "vitest";
import {
  PROVIDER_SCORE_WEIGHTS,
  LIQUID_PROVIDER_DESCRIPTORS,
  scoreLiquidProvider,
  scoreLiquidProviders,
  type ProviderScoreInput,
} from "./provider-score";

const marinade: ProviderScoreInput = {
  id: "marinade",
  name: "Marinade",
  tokenSymbol: "mSOL",
  rewardFeePct: 0,
  withdrawalFeePct: 0.2,
  instantUnstakeFeeRangePct: [0.03, 1.5],
  liquidity: "good",
  rateSolPerToken: 1.4187,
  status: "operational",
};

const jito: ProviderScoreInput = {
  id: "jito",
  name: "Jito",
  tokenSymbol: "JitoSOL",
  rewardFeePct: 4,
  withdrawalFeePct: 0.1,
  instantUnstakeFeeRangePct: [0.03, 0.3],
  liquidity: "deepest",
  rateSolPerToken: 1.312,
  status: "operational",
};

describe("liquid provider scoring", () => {
  it("scores verified cost fields in the 0-100 range", () => {
    for (const input of [marinade, jito]) {
      const s = scoreLiquidProvider(input);
      expect(s.score).toBeGreaterThanOrEqual(0);
      expect(s.score).toBeLessThanOrEqual(100);
      expect(s.breakdown.rewardFee).toBeGreaterThanOrEqual(0);
      expect(s.breakdown.delayedExit).toBeGreaterThanOrEqual(0);
      expect(s.breakdown.instantExit).toBeGreaterThanOrEqual(0);
    }
  });

  it("puts zero weight-sum error: weights total 100", () => {
    const total =
      PROVIDER_SCORE_WEIGHTS.rewardFee +
      PROVIDER_SCORE_WEIGHTS.delayedExit +
      PROVIDER_SCORE_WEIGHTS.instantExit +
      PROVIDER_SCORE_WEIGHTS.liquidity;
    expect(total).toBe(100);
  });

  it("reward fee is the dominant driver (0% beats 4%)", () => {
    const m = scoreLiquidProvider(marinade);
    const j = scoreLiquidProvider(jito);
    expect(m.breakdown.rewardFee).toBe(100);
    expect(j.breakdown.rewardFee).toBe(20);
    // Jito wins on exit fees and liquidity, but cannot out-earn a 45-point
    // reward-fee gap on its other 55 points.
    expect(m.score).toBeGreaterThan(j.score);
  });

  it("ranks Marinade first and marks exactly one recommendation", () => {
    const r = scoreLiquidProviders([jito, marinade], { amountSol: 0.05 });
    expect(r.providers[0].id).toBe("marinade");
    expect(r.recommended?.id).toBe("marinade");
    expect(r.providers.filter((p) => p.isRecommended)).toHaveLength(1);
    expect(r.margin).toBeGreaterThan(0);
    expect(r.headline).toContain("0.050 SOL");
    expect(r.headline).toContain("Marinade");
  });

  it("handles a single available provider without inventing a runner-up", () => {
    const r = scoreLiquidProviders([marinade], { amountSol: 5 });
    expect(r.recommended?.id).toBe("marinade");
    expect(r.margin).toBe(0);
    expect(r.headline).toContain("only available provider");
  });

  it("handles no providers without throwing", () => {
    const r = scoreLiquidProviders([]);
    expect(r.recommended).toBeNull();
    expect(r.providers).toHaveLength(0);
    expect(r.headline).toMatch(/no liquid staking provider/i);
  });

  it("declares an in-console exit route for both providers", () => {
    const r = scoreLiquidProviders([marinade, jito]);
    for (const p of r.providers) {
      expect(p.exitRoute).toContain("in-console");
    }
  });

  it("exposes the deep/ good liquidity descriptors", () => {
    expect(LIQUID_PROVIDER_DESCRIPTORS.marinade.liquidity).toBe("good");
    expect(LIQUID_PROVIDER_DESCRIPTORS.jito.liquidity).toBe("deepest");
  });

  it("never returns a transaction or signature", () => {
    const r = scoreLiquidProviders([marinade, jito]);
    expect(r).not.toHaveProperty("transaction");
    expect(r).not.toHaveProperty("signature");
  });
});
