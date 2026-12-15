import { describe, it, expect } from "vitest";
import { buildTradeEstimates, buyQuickAmounts } from "@/lib/trading/estimates";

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

  it("defaults to spot estimates without curve reserves", () => {
    const e = buildTradeEstimates({ ...BASE, side: "buy" });
    expect(e.curveBased).toBe(false);
    expect(e.priceImpactPct).toBeNull();
  });

  it("uses bonding-curve math for buys when reserves are present", () => {
    // s=30 SOL, t=1e9 MULO (spot = 3e-8 SOL/MULO), buy 1 SOL, 1% fee -> net 0.99
    // out = t*net/(s+net) = 1e9*0.99/30.99
    const e = buildTradeEstimates({
      side: "buy",
      amount: 1,
      priceSol: 3e-8,
      slippage: 0.02,
      totalFeePct: 0.01,
      curve: { virtualSolReserves: 30, virtualTokenReserves: 1e9 },
    });
    expect(e.curveBased).toBe(true);
    expect(e.feeAdjustedEstimate).toBeCloseTo(31945788.964182, 2);
    expect(e.avgPrice).toBeCloseTo(3.099e-8, 13);
    expect(e.priceImpactPct).toBeCloseTo(3.1946, 3);
    expect(e.minimumReceived).toBeCloseTo(31306873.184898, 2);
    expect(e.effectivePrice).toBeCloseTo(3.13030303030303e-8, 14);
  });

  it("uses bonding-curve math for sells when reserves are present", () => {
    // Sell 10M MULO gross into curve; 1% total fee deducted from SOL output.
    // gross = 30*1e7/(1e9+1e7) = 0.297029703; net = gross*0.99
    const e = buildTradeEstimates({
      side: "sell",
      amount: 10_000_000,
      priceSol: 3e-8,
      slippage: 0.02,
      totalFeePct: 0.01,
      curve: { virtualSolReserves: 30, virtualTokenReserves: 1e9 },
    });
    expect(e.curveBased).toBe(true);
    expect(e.feeAdjustedEstimate).toBeCloseTo(0.2940594059, 9);
    expect(e.avgPrice).toBeCloseTo(34006734.006734, 0);
    expect(e.priceImpactPct).toBeCloseTo(0.9901, 3);
    expect(e.minimumReceived).toBeCloseTo(0.2881782178, 9);
  });

  it("deducts only the protocol fee pre-curve on buys; partner fee is on top", () => {
    // Total 1.75% = 1.25% protocol (pre-curve) + 0.5% partner (on top).
    // Curve input = 1 * 0.9875; out = 1e9*0.9875/(30+0.9875)
    const e = buildTradeEstimates({
      side: "buy",
      amount: 1,
      priceSol: 3e-8,
      slippage: 0.02,
      totalFeePct: 0.0175,
      partnerFeePct: 0.005,
      curve: { virtualSolReserves: 30, virtualTokenReserves: 1e9 },
    });
    expect(e.curveBased).toBe(true);
    expect(e.fee).toBeCloseTo(0.0175, 10);
    expect(e.feeAdjustedEstimate).toBeCloseTo(31867688.584106, 2);
    expect(e.avgPrice).toBeCloseTo(3.09875e-8, 12);
    expect(e.priceImpactPct).toBeCloseTo(3.186769, 4);
    expect(e.minimumReceived).toBeCloseTo(31230334.812424, 2);
    expect(e.effectivePrice).toBeCloseTo(3.137974683544304e-8, 13);
  });

  it("deducts protocol + partner fees from sell output (partner on gross)", () => {
    // Gross curve out for 10M tokens; net = gross*(1-0.0125-0.005);
    // min received = gross*0.9875*0.98 - gross*0.005 (partner paid separately).
    const e = buildTradeEstimates({
      side: "sell",
      amount: 10_000_000,
      priceSol: 3e-8,
      slippage: 0.02,
      totalFeePct: 0.0175,
      partnerFeePct: 0.005,
      curve: { virtualSolReserves: 30, virtualTokenReserves: 1e9 },
    });
    expect(e.curveBased).toBe(true);
    expect(e.fee).toBeCloseTo(0.0051980198, 9);
    expect(e.feeAdjustedEstimate).toBeCloseTo(0.2918316832, 9);
    expect(e.avgPrice).toBeCloseTo(34266327.396098, 0);
    expect(e.priceImpactPct).toBeCloseTo(0.990099, 4);
    expect(e.minimumReceived).toBeCloseTo(0.2859653465, 9);
  });

  it("scales buy presets to live curve reserves", () => {
    const tiny = buyQuickAmounts(0.222);
    expect(tiny).toHaveLength(4);
    expect(tiny[0]).toBeCloseTo(0.0222, 10);
    expect(tiny[3]).toBeCloseTo(0.222, 10);
    const nearGraduation = buyQuickAmounts(85);
    expect(nearGraduation[0]).toBeCloseTo(8.5, 10);
    expect(nearGraduation[3]).toBeCloseTo(85, 10);
  });

  it("falls back to fixed buy presets when reserves are unknown", () => {
    expect(buyQuickAmounts(null)).toEqual([0.1, 0.5, 1, 5]);
    expect(buyQuickAmounts(undefined)).toEqual([0.1, 0.5, 1, 5]);
    expect(buyQuickAmounts(0)).toEqual([0.1, 0.5, 1, 5]);
    expect(buyQuickAmounts(-1)).toEqual([0.1, 0.5, 1, 5]);
  });

  it("falls back to spot when curve reserves are invalid", () => {
    const e = buildTradeEstimates({
      ...BASE,
      side: "buy",
      curve: { virtualSolReserves: 0, virtualTokenReserves: 0 },
    });
    expect(e.curveBased).toBe(false);
    expect(e.priceImpactPct).toBeNull();
    expect(e.feeAdjustedEstimate).toBeCloseTo(883.928571, 3);
    expect(e.avgPrice).toBeCloseTo(BASE.priceSol, 6);
  });
});