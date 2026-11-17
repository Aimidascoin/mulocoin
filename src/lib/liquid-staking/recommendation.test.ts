import { describe, expect, it } from "vitest";
import { compareLiquidProviders, recommendStaking } from "./recommendation";

describe("staking recommendation engine", () => {
  it("recommends liquid when amount is below native minimum", () => {
    const r = recommendStaking({
      amountSol: 0.5,
      solPriceUsd: 70,
      preferences: [],
      nativeMinSol: 1,
      nativeEstimatedApyPct: 7,
      liquidEstimatedApyPct: 7,
      liquidWithdrawalFeePct: 0.2,
      liquidInstantUnstakeFeePct: 0.3,
      hasExistingLiquidAta: false,
    });
    expect(r.recommended).toBe("liquid");
    expect(r.native.viable).toBe(false);
  });

  it("recommends native when user wants to choose validator", () => {
    const r = recommendStaking({
      amountSol: 5,
      solPriceUsd: 70,
      preferences: ["choose_validator"],
      nativeMinSol: 1,
      nativeEstimatedApyPct: 7,
      liquidEstimatedApyPct: 7,
      liquidWithdrawalFeePct: 0.2,
      liquidInstantUnstakeFeePct: 0.3,
      hasExistingLiquidAta: false,
    });
    expect(r.recommended).toBe("native");
  });

  it("recommends liquid when user wants liquidity", () => {
    const r = recommendStaking({
      amountSol: 5,
      solPriceUsd: 70,
      preferences: ["liquidity"],
      nativeMinSol: 1,
      nativeEstimatedApyPct: 7,
      liquidEstimatedApyPct: 7,
      liquidWithdrawalFeePct: 0.2,
      liquidInstantUnstakeFeePct: 0.3,
      hasExistingLiquidAta: false,
    });
    expect(r.recommended).toBe("liquid");
  });

  it("recommends native when user wants low protocol risk", () => {
    const r = recommendStaking({
      amountSol: 5,
      solPriceUsd: 70,
      preferences: ["low_protocol_risk"],
      nativeMinSol: 1,
      nativeEstimatedApyPct: 7,
      liquidEstimatedApyPct: 7,
      liquidWithdrawalFeePct: 0.2,
      liquidInstantUnstakeFeePct: 0.3,
      hasExistingLiquidAta: false,
    });
    expect(r.recommended).toBe("native");
  });

  it("recommends native by default for >= 1 SOL", () => {
    const r = recommendStaking({
      amountSol: 5,
      solPriceUsd: 70,
      preferences: [],
      nativeMinSol: 1,
      nativeEstimatedApyPct: 7,
      liquidEstimatedApyPct: 7,
      liquidWithdrawalFeePct: 0.2,
      liquidInstantUnstakeFeePct: 0.3,
      hasExistingLiquidAta: false,
    });
    expect(r.recommended).toBe("native");
  });

  it("never auto-executes (result has no tx)", () => {
    const r = recommendStaking({
      amountSol: 5,
      solPriceUsd: 70,
      preferences: [],
      nativeMinSol: 1,
      nativeEstimatedApyPct: 7,
      liquidEstimatedApyPct: 7,
      liquidWithdrawalFeePct: 0.2,
      liquidInstantUnstakeFeePct: 0.3,
      hasExistingLiquidAta: false,
    });
    expect(r).not.toHaveProperty("transaction");
    expect(r).not.toHaveProperty("signature");
    expect(r.disclaimer).toMatch(/not personalised financial advice/i);
  });

  it("includes reasons and pros/cons for both", () => {
    const r = recommendStaking({
      amountSol: 5,
      solPriceUsd: 70,
      preferences: [],
      nativeMinSol: 1,
      nativeEstimatedApyPct: 7,
      liquidEstimatedApyPct: 7,
      liquidWithdrawalFeePct: 0.2,
      liquidInstantUnstakeFeePct: 0.3,
      hasExistingLiquidAta: false,
    });
    expect(r.reasons.length).toBeGreaterThan(0);
    expect(r.native.pros.length).toBeGreaterThan(0);
    expect(r.liquid.cons.length).toBeGreaterThan(0);
  });

  it("returns the liquid provider comparison (mSOL vs JitoSOL)", () => {
    const r = recommendStaking({
      amountSol: 5,
      solPriceUsd: 70,
      preferences: [],
      nativeMinSol: 1,
      nativeEstimatedApyPct: 7,
      liquidEstimatedApyPct: 7,
      liquidWithdrawalFeePct: 0.2,
      liquidInstantUnstakeFeePct: 0.3,
      hasExistingLiquidAta: false,
    });
    expect(r.liquidProviders).toHaveLength(2);
    const ids = r.liquidProviders.map((p) => p.id);
    expect(ids).toContain("marinade");
    expect(ids).toContain("jito");
  });

  it("computes JitoSOL net APY after the 4% reward fee", () => {
    const providers = compareLiquidProviders();
    const jito = providers.find((p) => p.id === "jito");
    expect(jito).toBeDefined();
    // gross ~7.6% minus 4% reward fee, minus small exit-cost drag
    expect(jito!.rewardFeePct).toBe(4);
    expect(jito!.netApyPct).toBeLessThan(jito!.grossApyPct);
    expect(jito!.netApyPct).toBeGreaterThan(0);
    const marinade = providers.find((p) => p.id === "marinade");
    expect(marinade).toBeDefined();
    expect(marinade!.rewardFeePct).toBe(0);
    // mSOL net = gross - small exit-cost amortisation drag
    expect(marinade!.netApyPct).toBeLessThanOrEqual(marinade!.grossApyPct);
  });

  it("never auto-executes and lists providers without signing", () => {
    const r = recommendStaking({
      amountSol: 5,
      solPriceUsd: 70,
      preferences: [],
      nativeMinSol: 1,
      nativeEstimatedApyPct: 7,
      liquidEstimatedApyPct: 7,
      liquidWithdrawalFeePct: 0.2,
      liquidInstantUnstakeFeePct: 0.3,
      hasExistingLiquidAta: false,
    });
    expect(r).not.toHaveProperty("transaction");
    expect(r).not.toHaveProperty("signature");
    expect(r.disclaimer).toMatch(/not personalised financial advice/i);
  });
});
