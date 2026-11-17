import { describe, expect, it } from "vitest";
import { epochsPerYear, estimateRewards, REWARD_DISCLAIMER } from "./rewards";

describe("reward estimation engine", () => {
  it("applies commission exactly once via net APY", () => {
    const r = estimateRewards({
      amountSol: 100,
      grossApyPct: 7,
      commissionPct: 10,
      solPriceUsd: 200,
    });
    expect(r.grossApyPct).toBe(7);
    expect(r.netApyPct).toBeCloseTo(6.3, 2);
    expect(r.annual.sol).toBeCloseTo(6.3, 6);
    expect(r.annual.usd).toBeCloseTo(1260, 2);
    expect(r.monthly.sol).toBeCloseTo(6.3 / 12, 6);
    expect(r.weekly.sol).toBeCloseTo(6.3 / 52, 6);
  });

  it("handles zero commission", () => {
    const r = estimateRewards({
      amountSol: 10,
      grossApyPct: 7,
      commissionPct: 0,
    });
    expect(r.netApyPct).toBe(7);
    expect(r.annual.sol).toBeCloseTo(0.7, 6);
    expect(r.annual.usd).toBeNull();
  });

  it("never emits negative or NaN rewards", () => {
    const r = estimateRewards({
      amountSol: Number.NaN,
      grossApyPct: -5,
      commissionPct: 200,
      solPriceUsd: null,
    });
    expect(r.amountSol).toBe(0);
    expect(r.grossApyPct).toBe(0);
    expect(r.annual.sol).toBe(0);
    expect(Number.isNaN(r.netApyPct)).toBe(false);
  });

  it("scales linearly with amount", () => {
    const small = estimateRewards({
      amountSol: 1,
      grossApyPct: 7,
      commissionPct: 5,
    });
    const large = estimateRewards({
      amountSol: 10,
      grossApyPct: 7,
      commissionPct: 5,
    });
    expect(large.annual.sol).toBeCloseTo(small.annual.sol * 10, 6);
  });

  it("always attaches the disclaimer and a sane epoch count", () => {
    const r = estimateRewards({
      amountSol: 1,
      grossApyPct: 7,
      commissionPct: 0,
    });
    expect(r.disclaimer).toBe(REWARD_DISCLAIMER);
    expect(r.disclaimer).toMatch(/not guaranteed/i);
    expect(epochsPerYear()).toBeGreaterThan(150);
  });
});
