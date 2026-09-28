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
  wallet: string;
}

interface TokenBalance {
  accountIndex: number;
  mint: string;
  owner?: string;
  uiTokenAmount: { amount: string; decimals: number };
}

export interface PumpfunTransaction {
  meta: {
    err: unknown;
    blockTime?: number | null;
    preBalances: number[];
    postBalances: number[];
    preTokenBalances: TokenBalance[];
    postTokenBalances: TokenBalance[];
    logMessages?: string[];
    innerInstructions?: Array<{
      instructions?: Array<{
        programId?: string | { toBase58?(): string } | { toString?(): string };
        parsed?: {
          type?: string;
          info?: {
            destination?: string;
            source?: string;
            lamports?: number;
          } | null;
        } | null;
      }>;
    }>;
  } | null;
  blockTime: number | null;
  transaction: {
    message: {
      accountKeys?: Array<{ pubkey: { toBase58(): string } }>;
      staticAccountKeys?: Array<{ toBase58(): string }>;
      instructions?: Array<{
        programId?: string | { toBase58?(): string } | { toString?(): string };
        parsed?: {
          type?: string;
          info?: {
            destination?: string;
            source?: string;
            lamports?: number;
          } | null;
        } | null;
      }>;
    };
  };
}

function programIdString(
  programId: string | { toBase58?(): string } | { toString?(): string } | undefined
): string {
  if (!programId) return "";
  if (typeof programId === "string") return programId;
  if (typeof (programId as { toBase58?(): string }).toBase58 === "function") {
    return (programId as { toBase58(): string }).toBase58();
  }
  if (typeof (programId as { toString?(): string }).toString === "function") {
    return (programId as { toString(): string }).toString();
  }
  return String(programId);
}

const SYSTEM_PROGRAM = "11111111111111111111111111111111";

function systemTransfers(tx: PumpfunTransaction): Array<{
  source: string;
  destination: string;
  lamports: number;
}> {
  const transfers: Array<{
    source: string;
    destination: string;
    lamports: number;
  }> = [];
  const instructions = [
    ...(tx.transaction.message.instructions ?? []),
    ...(tx.meta?.innerInstructions ?? []).flatMap(
      (group) => group.instructions ?? []
    ),
  ];
  for (const instruction of instructions) {
    if (programIdString(instruction.programId) !== SYSTEM_PROGRAM) continue;
    const info = instruction.parsed?.info;
    if (!info || typeof info.lamports !== "number") continue;
    if (!info.source || !info.destination) continue;
    transfers.push({
      source: info.source,
      destination: info.destination,
      lamports: info.lamports,
    });
  }
  return transfers;
}

function largestCurveFlow(
  tx: PumpfunTransaction,
  curvePda: string
): { into: number; out: number } {
  let into = 0;
  let out = 0;
  for (const transfer of systemTransfers(tx)) {
    if (transfer.destination === curvePda && transfer.lamports > into) {
      into = transfer.lamports;
    }
    if (transfer.source === curvePda && transfer.lamports > out) {
      out = transfer.lamports;
    }
  }
  return { into, out };
}

/**
 * The largest single lamport flow between the curve and the trader is the
 * fill's quote. Netting the curve's balance change is wrong for routes through
 * Jupiter's exact-quote-in path: the leftover of the payer's `maxSolIn` is
 * deposited into the same curve account as the quote (132080 + 2267060 for the
 * same 80596-MULO buy), so the balance delta prices that EARN is 5.8% above
 * the actual fill while the trade right after shows the real ~2.813e-8.
 */
function curveSwapLamports(
  tx: PumpfunTransaction,
  curvePda: string,
  side: "buy" | "sell",
  netDelta: number
): number {
  const flow = largestCurveFlow(tx, curvePda);
  const largest = side === "buy" ? flow.into : flow.out;
  return largest > 0 ? largest : netDelta;
}

/**
 * Turn a pump.fun bonding-curve transaction into a swap tick, or null when the
 * transaction is not a trade.
 *
 * The price comes from the curve's own balance changes, not the trader's. The
 * curve is the AMM: it hands out MULO and takes in SOL, so the largest single
 * lamport flow between the trader and the curve is the quote. Netting the
 * balance delta is wrong for routes through Jupiter's exact-quote-in path:
 * the leftover of `maxSolIn` is deposited into the curve alongside the quote,
 * so the delta prices that trade ~5.8% above the real fill. A trader's own
 * lamport delta is even worse — priority-fee rebates and split fee accounts
 * understated the spend by up to 8x and painted a false 7x wick.
 */
export function parseSwapFromTransaction(
  tx: PumpfunTransaction | null,
  curvePda: string,
  fallbackBlockTime: number | null | undefined
): ParsedSwap | null {
  if (!tx || !tx.meta || tx.meta.err) return null;

  const meta = tx.meta;
  const logs = meta.logMessages ?? [];
  const isPumpSwap =
    logs.some((l) => l.includes(`Program ${PUMP_PROGRAM} invoke`)) &&
    logs.some((l) => /Program log: Instruction: (Buy|Sell)/.test(l));
  if (!isPumpSwap) return null;

  // CreateV2 mints the whole supply straight into the curve, so the curve's
  // token delta is a mint rather than a trade, and its lamport delta is
  // tangled with the rent for the accounts being created. Launch and setup
  // transactions are not price points.
  if (logs.some((l) => l.includes("Instruction: MintTo"))) return null;

  const message = tx.transaction.message;
  const keys = message.accountKeys
    ? message.accountKeys.map((k) => k.pubkey)
    : message.staticAccountKeys ?? [];
  const curveIndex = keys.findIndex((k) => k.toBase58() === curvePda);
  if (curveIndex < 0) return null;

  let curveMuloDelta = 0;
  for (const post of meta.postTokenBalances) {
    if (post.mint !== MULO_MINT || post.owner !== curvePda) continue;
    const pre = meta.preTokenBalances.find(
      (b) => b.accountIndex === post.accountIndex
    );
    curveMuloDelta +=
      Number(post.uiTokenAmount.amount) -
      (pre ? Number(pre.uiTokenAmount.amount) : 0);
  }
  if (curveMuloDelta === 0) return null;

  // The trader is the non-curve account that moved the most MULO. This is
  // only used for attribution (buyers/sellers) - never for pricing.
  let wallet = "";
  let walletDelta = 0;
  for (const post of meta.postTokenBalances) {
    if (post.mint !== MULO_MINT || post.owner === curvePda) continue;
    if (!post.owner) continue;
    const pre = meta.preTokenBalances.find(
      (b) => b.accountIndex === post.accountIndex
    );
    const delta =
      Number(post.uiTokenAmount.amount) -
      (pre ? Number(pre.uiTokenAmount.amount) : 0);
    if (Math.abs(delta) > walletDelta) {
      walletDelta = Math.abs(delta);
      wallet = post.owner;
    }
  }

  const amountSol =
    curveSwapLamports(
      tx,
      curvePda,
      (curveMuloDelta < 0 ? "buy" : "sell"),
      Math.abs(
        (meta.postBalances[curveIndex] ?? 0) -
          (meta.preBalances[curveIndex] ?? 0)
      )
    ) / 1e9;
  if (amountSol === 0) return null;

  // The curve hands MULO out on a buy and takes it in on a sell.
  const side: "buy" | "sell" = curveMuloDelta < 0 ? "buy" : "sell";

  const time = (tx.blockTime ?? fallbackBlockTime ?? 0) * 1000;
  if (!time) return null;

  return {
    time,
    side,
    amountSol,
    amountMulo: Math.abs(curveMuloDelta) / 10 ** MULOCOIN.decimals,
    wallet,
  };
}

const TX_FETCH_CONCURRENCY = 12;
const CANDLES_CACHE_TTL_MS = 30_000;

const candlesCache = new Map<
  string,
  { at: number; result: CandleSeriesResult }
>();

/** Run `worker` over `items` with a bounded number of in-flight calls. */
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

async function loadCandles(
  intervalId: string,
  maxSignatures: number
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
        } catch {
          return null;
        }
      }
    );

    const swaps = parsed.filter((s): s is ParsedSwap => s !== null);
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

export async function fetchCandles(
  intervalId: string,
  maxSignatures = 300
): Promise<CandleSeriesResult> {
  const cacheKey = `${intervalId}:${maxSignatures}`;
  const cached = candlesCache.get(cacheKey);
  if (cached && Date.now() - cached.at < CANDLES_CACHE_TTL_MS) {
    return cached.result;
  }

  const result = await loadCandles(intervalId, maxSignatures);
  if (result.status !== "error") {
    candlesCache.set(cacheKey, { at: Date.now(), result });
  }
  return result;
}