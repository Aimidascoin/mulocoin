import { PublicKey } from "@solana/web3.js";
import { assertServerOnly } from "@/lib/server-safe";
import { getServerConnection } from "@/services/solana/server";
import { MULOCOIN } from "@/lib/mulocoin";
import { MULO_MINT } from "@/lib/constants";
import { bondingCurvePda } from "@/lib/trading/pumpfun/constants";

assertServerOnly();

export interface Candle {
  time: number;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
  buys: number;
  sells: number;
}

export interface CandleSeriesResult {
  status: "ready" | "unavailable" | "error";
  intervalSec: number;
  candles: Candle[];
  error?: string;
}

const PUMP_PROGRAM = "6EF8rrecthR5Dkzon8Nwu78hRvfCKubJ14M5uBEwF6P";

const INTERVAL_SECONDS: Record<string, number> = {
  "1m": 60,
  "5m": 300,
  "15m": 900,
  "1H": 3600,
  "4H": 14400,
  "1D": 86400,
  "1W": 604800,
};

export function candleIntervalSeconds(intervalId: string): number {
  return INTERVAL_SECONDS[intervalId] ?? 60;
}

export function buildCandlesFromSwaps(
  swaps: Array<{
    time: number;
    side: "buy" | "sell";
    amountSol: number;
    amountMulo: number;
  }>,
  intervalSec: number
): Candle[] {
  if (swaps.length === 0) return [];
  const ordered = [...swaps].sort((a, b) => a.time - b.time);
  const buckets = new Map<number, Candle>();
  for (const swap of ordered) {
    const bucketTime =
      Math.floor(swap.time / 1000 / intervalSec) * intervalSec * 1000;
    const price = swap.amountMulo > 0 ? swap.amountSol / swap.amountMulo : 0;
    const candle = buckets.get(bucketTime) ?? {
      time: bucketTime,
      open: price,
      high: price,
      low: price,
      close: price,
      volume: 0,
      buys: 0,
      sells: 0,
    };
    candle.close = price;
    candle.high = Math.max(candle.high, price);
    candle.low = Math.min(candle.low, price);
    candle.volume += swap.amountSol;
    if (swap.side === "buy") candle.buys += 1;
    else candle.sells += 1;
    buckets.set(bucketTime, candle);
  }
  return [...buckets.values()].sort((a, b) => a.time - b.time);
}

interface ParsedSwap {
  time: number;
  side: "buy" | "sell";
  amountSol: number;
  amountMulo: number;
}

export async function fetchCandles(
  intervalId: string,
  maxSignatures = 300
): Promise<CandleSeriesResult> {
  const intervalSec = candleIntervalSeconds(intervalId);
  let connection;
  try {
    connection = getServerConnection();
  } catch (err) {
    return {
      status: "error",
      intervalSec,
      candles: [],
      error: String(err),
    };
  }

  try {
    const curvePda = bondingCurvePda(
      new PublicKey(MULO_MINT)
    ).toBase58();
    const signatures = await connection.getSignaturesForAddress(
      new PublicKey(curvePda),
      { limit: maxSignatures }
    );

    const swaps: ParsedSwap[] = [];

    for (const sigInfo of signatures) {
      try {
        const tx = (await connection.getTransaction(sigInfo.signature, {
          maxSupportedTransactionVersion: 0,
        })) as {
          meta:
            | {
                err: unknown;
                blockTime?: number | null;
                preBalances: number[];
                postBalances: number[];
                preTokenBalances: Array<{
                  accountIndex: number;
                  mint: string;
                  owner?: string;
                  uiTokenAmount: { amount: string; decimals: number };
                }>;
                postTokenBalances: Array<{
                  accountIndex: number;
                  mint: string;
                  owner?: string;
                  uiTokenAmount: { amount: string; decimals: number };
                }>;
                logMessages?: string[];
              }
            | null;
          blockTime: number | null;
          transaction: {
            message: {
              accountKeys?: Array<{ pubkey: PublicKey }>;
              staticAccountKeys?: PublicKey[];
            };
          };
        } | null;

        if (!tx || !tx.meta || tx.meta.err) continue;

        const logs = tx.meta.logMessages ?? [];
        const isPumpSwap =
          logs.some((l) => l.includes(`Program ${PUMP_PROGRAM} invoke`)) &&
          logs.some((l) =>
            /Program log: Instruction: (Buy|Sell)/.test(l)
          );
        if (!isPumpSwap) continue;

        const meta = tx.meta;
        const deltas = new Map<string, number>();
        for (const post of meta.postTokenBalances) {
          if (post.mint !== MULOCOIN.mint || !post.owner) continue;
          const pre = meta.preTokenBalances.find(
            (b) => b.accountIndex === post.accountIndex
          );
          const delta =
            Number(post.uiTokenAmount.amount) -
            (pre ? Number(pre.uiTokenAmount.amount) : 0);
          if (delta !== 0) {
            deltas.set(post.owner, (deltas.get(post.owner) ?? 0) + delta);
          }
        }
        if (deltas.has(curvePda)) deltas.delete(curvePda);

        let trader = "";
        let amountMulo = 0;
        for (const [owner, delta] of deltas) {
          if (Math.abs(delta) > amountMulo) {
            amountMulo = Math.abs(delta);
            trader = owner;
          }
        }
        if (!trader || amountMulo === 0) continue;

        const traderDelta = deltas.get(trader) ?? 0;
        const side: "buy" | "sell" = traderDelta > 0 ? "buy" : "sell";

        const message = tx.transaction.message;
        const keys = message.accountKeys
          ? message.accountKeys.map((k) => k.pubkey)
          : message.staticAccountKeys ?? [];
        const traderIndex = keys.findIndex(
          (k) => k.toBase58() === trader
        );
        let amountSolLamports = 0;
        if (traderIndex >= 0) {
          amountSolLamports =
            (meta.postBalances[traderIndex] ?? 0) -
            (meta.preBalances[traderIndex] ?? 0);
        }
        const amountSol = Math.abs(amountSolLamports) / 1e9;

        const time = (tx.blockTime ?? sigInfo.blockTime ?? 0) * 1000;
        if (!time) continue;

        swaps.push({ time, side, amountSol, amountMulo: amountMulo / 10 ** MULOCOIN.decimals });
      } catch {
        // skip tx that cannot be parsed
      }
    }

    swaps.sort((a, b) => a.time - b.time);

    const candles = buildCandlesFromSwaps(swaps, intervalSec);

    return {
      status: swaps.length ? "ready" : "unavailable",
      intervalSec,
      candles,
    };
  } catch (err) {
    return {
      status: "error",
      intervalSec,
      candles: [],
      error: err instanceof Error ? err.message : String(err),
    };
  }
}