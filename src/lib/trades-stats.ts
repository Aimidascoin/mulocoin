export interface TradeRow {
  side: "buy" | "sell";
  amountSol: number;
  amountMulo: number;
  time: number;
  wallet: string;
}

export interface TradeStatsSummary {
  buys: number;
  sells: number;
  buyers: number;
  sellers: number;
  buyVolumeSol: number;
  sellVolumeSol: number;
  volumeSol: number;
  priceChangePct: { m5: number | null; h1: number | null; h24: number | null };
}

const WINDOWS = { m5: 5 * 60_000, h1: 60 * 60_000, h24: 24 * 60 * 60_000 };

function changeFor(
  windowMs: number,
  sorted: TradeRow[],
  prices: number[],
  now: number
): number | null {
  if (sorted.length === 0) return null;
  const start = now - windowMs;
  let base: number | null = null;
  for (let i = sorted.length - 1; i >= 0; i--) {
    if (sorted[i].time <= start) {
      base = prices[i];
      break;
    }
  }
  if (base === null && sorted[0].time > start) base = prices[0];
  if (base === null || !(base > 0)) return null;
  return (prices[prices.length - 1] / base - 1) * 100;
}

export function computeTradeStats(
  trades: TradeRow[],
  now: number = Date.now()
): TradeStatsSummary {
  const buys = trades.filter((t) => t.side === "buy");
  const sells = trades.filter((t) => t.side === "sell");

  const buyerSet = new Set(buys.map((t) => t.wallet));
  const sellerSet = new Set(sells.map((t) => t.wallet));

  const sorted = [...trades].sort((a, b) => a.time - b.time);
  const prices = sorted.map((t) =>
    t.amountMulo > 0 ? t.amountSol / t.amountMulo : 0
  );

  return {
    buys: buys.length,
    sells: sells.length,
    buyers: buyerSet.size,
    sellers: sellerSet.size,
    buyVolumeSol: buys.reduce((sum, t) => sum + t.amountSol, 0),
    sellVolumeSol: sells.reduce((sum, t) => sum + t.amountSol, 0),
    volumeSol: trades.reduce((sum, t) => sum + t.amountSol, 0),
    priceChangePct: {
      m5: changeFor(WINDOWS.m5, sorted, prices, now),
      h1: changeFor(WINDOWS.h1, sorted, prices, now),
      h24: changeFor(WINDOWS.h24, sorted, prices, now),
    },
  };
}