import { PublicKey } from "@solana/web3.js";
import { bondingCurvePda } from "@/lib/trading/pumpfun/constants";
import { getServerConnection } from "@/services/solana/server";
import { MULO_MINT } from "@/lib/constants";
import {
  computeTradeStats,
  type TradeRow,
} from "@/lib/trades-stats";
import {
  parseSwapFromTransaction,
  type PumpfunTransaction,
} from "@/services/market/candles";

const TX_FETCH_CONCURRENCY = 12;

export interface PumpfunTradeStats {
  available: boolean;
  error?: string;
  buys: number;
  sells: number;
  buyers: number;
  sellers: number;
  buyVolumeSol: number;
  sellVolumeSol: number;
  volumeSol: number;
  priceChangePct: { m5: number | null; h1: number | null; h24: number | null };
}

async function mapWithConcurrency<T, R>(
  items: T[],
  limit: number,
  worker: (item: T) => Promise<R>
): Promise<R[]> {
  const results: R[] = new Array(items.length);
  let cursor = 0;

  async function run() {
    while (cursor < items.length) {
      const index = cursor++;
      results[index] = await worker(items[index]);
    }
  }

  await Promise.all(
    Array.from({ length: Math.min(limit, items.length) }, () => run())
  );
  return results;
}

export async function findPumpFunTrades(): Promise<PumpfunTradeStats> {
  const empty: PumpfunTradeStats = {
    available: false,
    buys: 0,
    sells: 0,
    buyers: 0,
    sellers: 0,
    buyVolumeSol: 0,
    sellVolumeSol: 0,
    volumeSol: 0,
    priceChangePct: { m5: null, h1: null, h24: null },
  };

  let connection;
  try {
    connection = getServerConnection();
  } catch {
    return empty;
  }

  try {
    const curvePda = bondingCurvePda(new PublicKey(MULO_MINT)).toBase58();
    const signatures = await connection.getSignaturesForAddress(
      new PublicKey(curvePda),
      { limit: 60 }
    );

    const parsed = await mapWithConcurrency(
      signatures,
      TX_FETCH_CONCURRENCY,
      async (sigInfo) => {
        try {
          const tx = (await connection.getParsedTransaction(
            sigInfo.signature,
            { maxSupportedTransactionVersion: 0 }
          )) as PumpfunTransaction | null;
          return parseSwapFromTransaction(tx, curvePda, sigInfo.blockTime);
        } catch (err) {
          console.error("Failed to parse transaction:", err);
          return null;
        }
      }
    );

    const trades: TradeRow[] = parsed
      .filter((s): s is NonNullable<typeof s> => s !== null && Boolean(s.wallet))
      .map((s) => ({
        side: s.side,
        amountSol: s.amountSol,
        amountMulo: s.amountMulo,
        time: s.time,
        wallet: s.wallet,
      }));

    if (trades.length === 0) return { ...empty, available: true };

    const summary = computeTradeStats(trades);

    return {
      available: true,
      buys: summary.buys,
      sells: summary.sells,
      buyers: summary.buyers,
      sellers: summary.sellers,
      buyVolumeSol: summary.buyVolumeSol,
      sellVolumeSol: summary.sellVolumeSol,
      volumeSol: summary.volumeSol,
      priceChangePct: summary.priceChangePct,
    };
  } catch (err) {
    console.error("pumpstats trade feed failed:", err);
    return {
      ...empty,
      error: err instanceof Error ? err.message : String(err),
    };
  }
}