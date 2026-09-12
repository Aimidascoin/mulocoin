import { describe, it, expect } from "vitest";
import { MULOCOIN } from "@/lib/mulocoin";
import {
  bondingCurveProgress,
  buybackEligible,
  creatorFeeSol,
  estimateMuloReceived,
  marketCapUsd,
  solRemainingToGraduation,
} from "@/lib/derived";

describe("market cap", () => {
  it("equals total supply times the verified price", () => {
    expect(marketCapUsd(0.000214)).toBeCloseTo(214_000, 2);
  });

  it("is zero for a zero price", () => {
    expect(marketCapUsd(0)).toBe(0);
  });

  it("uses the configured total supply constant", () => {
    expect(MULOCOIN.totalSupply).toBe(1_000_000_000);
  });
});

describe("bonding curve", () => {
  it("uses the 85 SOL graduation target from config", () => {
    expect(MULOCOIN.graduationTargetSol).toBe(85);
  });

  it("computes progress as a percentage of the target", () => {
    expect(bondingCurveProgress(38.5)).toBeCloseTo(45.294117647, 3);
  });

  it("caps at 100% once the target is reached", () => {
    expect(bondingCurveProgress(85)).toBe(100);
    expect(bondingCurveProgress(120)).toBe(100);
  });

  it("returns 0 for non-finite or negative raised amounts", () => {
    expect(bondingCurveProgress(-5)).toBe(0);
    expect(bondingCurveProgress(Number.NaN)).toBe(0);
  });

  it("reports remaining SOL to graduation", () => {
    expect(solRemainingToGraduation(38.5)).toBeCloseTo(46.5, 3);
    expect(solRemainingToGraduation(100)).toBe(0);
  });
});

describe("creator fees", () => {
  it("splits 40% of proceeds to the creator", () => {
    expect(MULOCOIN.creatorFeeShare).toBe(0.4);
    expect(creatorFeeSol(5)).toBeCloseTo(2, 6);
    expect(creatorFeeSol(19.475)).toBeCloseTo(7.79, 6);
  });

  it("returns zero for zero proceeds", () => {
    expect(creatorFeeSol(0)).toBe(0);
  });
});

describe("buyback threshold", () => {
  it("triggers at the configured 0.1 SOL threshold", () => {
    expect(MULOCOIN.buybackThresholdSol).toBe(0.1);
    expect(buybackEligible(0.1)).toBe(true);
    expect(buybackEligible(1.5)).toBe(true);
  });

  it("does not trigger below threshold", () => {
    expect(buybackEligible(0.0999999)).toBe(false);
    expect(buybackEligible(0)).toBe(false);
  });
});

describe("exchange estimate", () => {
  it("converts SOL to MULO by the SOL price", () => {
    expect(estimateMuloReceived(1, 0.00112)).toBeCloseTo(892.857143, 3);
  });

  it("returns -1 without a valid price", () => {
    expect(estimateMuloReceived(1, 0)).toBe(-1);
    expect(estimateMuloReceived(1, Number.NaN)).toBe(-1);
  });
});