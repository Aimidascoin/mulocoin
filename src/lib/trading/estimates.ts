export interface TradeEstimatesInput {
  side: "buy" | "sell";
  amount: number;
  priceSol: number | null;
  slippage: number;
  totalFeePct: number;
}

export interface TradeEstimates {
  fee: number | null;
  netAmount: number | null;
  feeAdjustedEstimate: number | null;
  avgPrice: number | null;
  avgPriceUnit: "MULO/SOL" | "SOL/MULO";
  minimumReceived: number | null;
  effectivePrice: number | null;
}

export function buildTradeEstimates(input: TradeEstimatesInput): TradeEstimates {
  const { side, amount, priceSol, slippage, totalFeePct } = input;
  const amountValid = amount > 0;
  const hasPrice = priceSol !== null && priceSol > 0;

  const fee = !amountValid || !hasPrice ? null : amount * totalFeePct;

  const netAmount = fee === null ? null : amount - fee;

  const feeAdjustedEstimate =
    netAmount === null || !hasPrice
      ? null
      : side === "buy"
        ? netAmount / priceSol
        : netAmount * priceSol;

  const avgPrice = !hasPrice ? null : side === "buy" ? priceSol : 1 / priceSol;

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
  };
}