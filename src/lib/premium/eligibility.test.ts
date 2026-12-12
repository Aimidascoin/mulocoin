import { describe, expect, it } from "vitest";

import { evaluatePremiumEligibility } from "./eligibility";
import { getPremiumConfig } from "./config";

const base = { minStakeSol: 1, minMuloHold: 100_000 };

describe("evaluatePremiumEligibility", () => {
  it("qualifies via stake at the threshold", () => {
    const result = evaluatePremiumEligibility({ ...base, stakeSol: 1, muloBalance: 0 });
    expect(result.entitled).toBe(true);
    expect(result.qualifiedVia).toBe("stake");
  });

  it("qualifies via holdings at the threshold", () => {
    const result = evaluatePremiumEligibility({
      ...base,
      stakeSol: 0.2,
      muloBalance: 100_000,
    });
    expect(result.entitled).toBe(true);
    expect(result.qualifiedVia).toBe("hold");
  });

  it("reports both when both legs qualify", () => {
    const result = evaluatePremiumEligibility({
      ...base,
      stakeSol: 2.5,
      muloBalance: 250_000,
    });
    expect(result.qualifiedVia).toBe("both");
  });

  it("does not qualify just below both thresholds", () => {
    const result = evaluatePremiumEligibility({
      ...base,
      stakeSol: 0.999,
      muloBalance: 99_999,
    });
    expect(result.entitled).toBe(false);
    expect(result.qualifiedVia).toBeNull();
  });

  it("never qualifies on holdings when the balance read failed (null)", () => {
    const result = evaluatePremiumEligibility({
      ...base,
      stakeSol: 0,
      muloBalance: null,
    });
    expect(result.entitled).toBe(false);
    expect(result.muloBalance).toBeNull();
  });

  it("sanitizes non-finite stake inputs to zero", () => {
    const result = evaluatePremiumEligibility({
      ...base,
      stakeSol: Number.NaN,
      muloBalance: 0,
    });
    expect(result.stakeSol).toBe(0);
    expect(result.entitled).toBe(false);
  });
});

describe("getPremiumConfig", () => {
  it("defaults to the moderate thresholds", () => {
    delete process.env.PREMIUM_MIN_STAKE_SOL;
    delete process.env.PREMIUM_MIN_MULO_HOLD;
    const config = getPremiumConfig();
    expect(config.minStakeSol).toBe(1);
    expect(config.minMuloHold).toBe(100_000);
    expect(config.tokenTtlMs).toBe(24 * 60 * 60 * 1000);
  });

  it("honors env overrides and falls back on invalid values", () => {
    process.env.PREMIUM_MIN_STAKE_SOL = "2.5";
    process.env.PREMIUM_MIN_MULO_HOLD = "not-a-number";
    const config = getPremiumConfig();
    expect(config.minStakeSol).toBe(2.5);
    expect(config.minMuloHold).toBe(100_000);
    delete process.env.PREMIUM_MIN_STAKE_SOL;
    delete process.env.PREMIUM_MIN_MULO_HOLD;
  });
});
