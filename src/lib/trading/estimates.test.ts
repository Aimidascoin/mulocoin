import { describe, it, expect } from "vitest";
import { buildTradeEstimates } from "@/lib/trading/estimates";

const BASE = {
  amount: 1,
  priceSol: 0.00112,
  slippage: 0.02,
  totalFeePct: 0.01,
} as const;

describe("buildTradeEstimates", () => {
  it("computes buy side numbers", () => {
    const e = buildTradeEstimates({ ...BASE, side: "buy" });
    expect(e.fee).toBeCloseTo(0.01, 6);
    expect(e.netAmount).toBeCloseTo(0.99, 6);
    expect(e.feeAdjustedEstimate).toBeCloseTo(883.928571, 3);
    expect(e.avgPrice).toBeCloseTo(0.00112, 6);
    expect(e.avgPriceUnit).toBe("MULO/SOL");
    expect(e.minimumReceived).toBeCloseTo(866.25, 2);
    expect(e.effectivePrice).toBeCloseTo(0.00113127, 6);
  });

  it("computes sell side numbers", () => {
    const e = buildTradeEstimates({ ...BASE, side: "sell" });
    expect(e.fee).toBeCloseTo(0.01, 6);
    expect(e.netAmount).toBeCloseTo(0.99, 6);
    expect(e.feeAdjustedEstimate).toBeCloseTo(0.0011088, 6);
    expect(e.avgPrice).toBeCloseTo(892.857143, 3);
    expect(e.avgPriceUnit).toBe("SOL/MULO");
    expect(e.minimumReceived).toBeCloseTo(0.001086624, 6);
    expect(e.effectivePrice).toBeCloseTo(901.875901, 3);
  });

  it("returns nulls when the price is missing", () => {
    const e = buildTradeEstimates({ ...BASE, side: "buy", priceSol: null });
    expect(e.fee).toBeNull();
    expect(e.netAmount).toBeNull();
    expect(e.feeAdjustedEstimate).toBeNull();
    expect(e.avgPrice).toBeNull();
    expect(e.minimumReceived).toBeNull();
    expect(e.effectivePrice).toBeNull();
  });

  it("returns nulls for a zero amount", () => {
    const e = buildTradeEstimates({ ...BASE, side: "buy", amount: 0 });
    expect(e.fee).toBeNull();
    expect(e.feeAdjustedEstimate).toBeNull();
  });

  it("computes minimum received as estimate minus slippage", () => {
    const e = buildTradeEstimates({ ...BASE, side: "buy", slippage: 0.05 });
    expect(e.minimumReceived).toBeCloseTo(e.feeAdjustedEstimate! * 0.95, 6);
  });
});