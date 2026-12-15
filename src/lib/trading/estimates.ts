export interface TradeCurveReserves {
  virtualSolReserves: number;
  virtualTokenReserves: number;
}

export interface TradeEstimatesInput {
  side: "buy" | "sell";
  amount: number;
  priceSol: number | null;
  slippage: number;
  totalFeePct: number;
  /**
   * Live bonding-curve virtual reserves (ui decimals). When present and
   * valid, estimates use the exact pump.fun curve formula (mirroring
   * quoteFromCurve in pumpfun/curve.ts, kept pure here because that
   * module is server-only). Absent/invalid reserves fall back to the
   * legacy spot-linear estimate.
   */
  curve?: TradeCurveReserves | null;
}

export interface TradeEstimates {
  fee: number | null;
  netAmount: number | null;
  feeAdjustedEstimate: number | null;
  avgPrice: number | null;
  avgPriceUnit: "MULO/SOL" | "SOL/MULO";
  minimumReceived: number | null;
  effectivePrice: number | null;
  priceImpactPct: number | null;
  curveBased: boolean;
}

export function buildTradeEstimates(input: TradeEstimatesInput): TradeEstimates {
  const { side, amount, priceSol, slippage, totalFeePct, curve } = input;
  const amountValid = amount > 0;
  const hasPrice = priceSol !== null && priceSol > 0;

  const fee = !amountValid || !hasPrice ? null : amount * totalFeePct;

  const netAmount = fee === null ? null : amount - fee;

  const s = curve?.virtualSolReserves ?? 0;
  const t = curve?.virtualTokenReserves ?? 0;
  const curveBased = netAmount !== null && s > 0 && t > 0;

  let feeAdjustedEstimate: number | null = null;
  let priceImpactPct: number | null = null;
  if (netAmount !== null && hasPrice) {
    if (curveBased) {
      const out =
        side === "buy" ? (t * netAmount) / (s + netAmount) : (s * netAmount) / (t + netAmount);
      if (out > 0) {
        feeAdjustedEstimate = out;
        const spot = side === "buy" ? t / s : s / t;
        const exec = out / netAmount;
        priceImpactPct = Math.max(0, (spot - exec) / spot) * 100;
      }
    }
    if (feeAdjustedEstimate === null) {
      feeAdjustedEstimate = side === "buy" ? netAmount / priceSol : netAmount * priceSol;
    }
  }

  // Legacy avgPrice semantics preserved: spot fallback is priceSol (buy) /
  // 1/priceSol (sell); curve mode is net-in / net-out executed ratio.
  const avgPrice =
    curveBased && feeAdjustedEstimate !== null && feeAdjustedEstimate > 0 && netAmount !== null
      ? netAmount / feeAdjustedEstimate
      : !hasPrice
        ? null
        : side === "buy"
          ? priceSol
          : 1 / priceSol;

  const avgPriceUnit: TradeEstimates["avgPriceUnit"] =
    side === "buy" ? "MULO/SOL" : "SOL/MULO";

  const minimumReceived =
    feeAdjustedEstimate === null ? null : feeAdjustedEstimate * (1 - slippage);

  const effectivePrice =
    feeAdjustedEstimate === null || feeAdjustedEstimate <= 0
      ? null
      : amount / feeAdjustedEstimate;

  return {
    fee,
    netAmount,
    feeAdjustedEstimate,
    avgPrice,
    avgPriceUnit,
    minimumReceived,
    effectivePrice,
    priceImpactPct,
    curveBased: curveBased && feeAdjustedEstimate !== null,
  };
}
