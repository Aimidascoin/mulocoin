export interface TradeCurveReserves {
  virtualSolReserves: number;
  virtualTokenReserves: number;
}

export interface TradeEstimatesInput {
  side: "buy" | "sell";
  amount: number;
  priceSol: number | null;
  slippage: number;
  /** Total fee fraction already including partnerFeePct (protocol + partner). */
  totalFeePct: number;
  /**
   * Partner-fee fraction of `totalFeePct`, paid as a separate on-top SOL
   * transfer (verified against gateway-built transactions). The remaining
   * protocol portion is deducted inside the curve amount/output. Defaults
   * to 0 (whole totalFeePct treated as protocol fee).
   */
  partnerFeePct?: number;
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
  const partnerFeePct = Math.min(
    Math.max(0, input.partnerFeePct ?? 0),
    Math.max(0, totalFeePct)
  );
  const protocolFeePct = Math.max(0, totalFeePct - partnerFeePct);
  const amountValid = amount > 0;
  const hasPrice = priceSol !== null && priceSol > 0;

  let fee = !amountValid || !hasPrice ? null : amount * totalFeePct;

  const netAmount = fee === null ? null : amount - fee;

  const s = curve?.virtualSolReserves ?? 0;
  const t = curve?.virtualTokenReserves ?? 0;
  const curveBased = netAmount !== null && s > 0 && t > 0;

  let feeAdjustedEstimate: number | null = null;
  let priceImpactPct: number | null = null;
  let curveAvgPrice: number | null = null;
  let curveMinimumReceived: number | null = null;

  if (netAmount !== null && hasPrice) {
    if (curveBased) {
      if (side === "buy") {
        // Program fee is deducted from the buy amount before the curve;
        // the partner fee is a separate on-top SOL transfer and does not
        // reduce tokens received.
        const curveIn = amount * (1 - protocolFeePct);
        const out = (t * curveIn) / (s + curveIn);
        if (out > 0) {
          feeAdjustedEstimate = out;
          const spot = t / s;
          const exec = out / curveIn;
          priceImpactPct = Math.max(0, (spot - exec) / spot) * 100;
          curveAvgPrice = curveIn / out;
          curveMinimumReceived = out * (1 - slippage);
        }
      } else {
        // Sell: gross tokens go into the curve; program fee is deducted
        // from SOL output and the partner fee is a % of gross output
        // (paid separately), so net received = gross * (1 - totalFeePct).
        const grossOut = (s * amount) / (t + amount);
        if (grossOut > 0) {
          fee = grossOut * totalFeePct;
          feeAdjustedEstimate = grossOut * (1 - protocolFeePct - partnerFeePct);
          if (feeAdjustedEstimate <= 0) feeAdjustedEstimate = null;
          const spot = s / t;
          const exec = grossOut / amount;
          priceImpactPct = Math.max(0, (spot - exec) / spot) * 100;
          if (feeAdjustedEstimate !== null) {
            curveAvgPrice = amount / feeAdjustedEstimate;
            curveMinimumReceived =
              grossOut * (1 - protocolFeePct) * (1 - slippage) -
              grossOut * partnerFeePct;
          }
        }
      }
    }
    if (feeAdjustedEstimate === null) {
      feeAdjustedEstimate = side === "buy" ? netAmount / priceSol : netAmount * priceSol;
    }
  }

  // Legacy avgPrice semantics preserved on the spot fallback: priceSol
  // (buy) / 1/priceSol (sell); curve mode uses the executed ratio.
  const avgPrice =
    curveBased && curveAvgPrice !== null
      ? curveAvgPrice
      : !hasPrice
        ? null
        : side === "buy"
          ? priceSol
          : 1 / priceSol;

  const avgPriceUnit: TradeEstimates["avgPriceUnit"] =
    side === "buy" ? "MULO/SOL" : "SOL/MULO";

  const minimumReceived =
    curveBased && curveMinimumReceived !== null
      ? curveMinimumReceived
      : feeAdjustedEstimate === null
        ? null
        : feeAdjustedEstimate * (1 - slippage);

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

/** Buy preset fractions of the SOL currently in the curve (real reserves). */
export const BUY_QUICK_FRACTIONS = [0.1, 0.25, 0.5, 1] as const;

/** Pre-graduation fallback presets (SOL) used until curve reserves load. */
export const BUY_QUICK_FALLBACK_SOL = [0.1, 0.5, 1, 5] as const;

/**
 * Quick-buy amounts scaled to live curve depth so presets stay sane from a
 * 0.2 SOL curve to the 85 SOL graduation target. Falls back to fixed SOL
 * amounts when reserves are unknown/invalid.
 */
export function buyQuickAmounts(currentSol: number | null | undefined): number[] {
  if (currentSol !== null && currentSol !== undefined && currentSol > 0) {
    return BUY_QUICK_FRACTIONS.map((f) => currentSol * f);
  }
  return [...BUY_QUICK_FALLBACK_SOL];
}
