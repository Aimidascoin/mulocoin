import type { Trade } from "@/types";
import { PublicKey } from "@solana/web3.js";
import { bondingCurvePda } from "@/lib/trading/pumpfun/constants";
import { getServerRpcUrls } from "@/services/solana/server";
import { MULO_MINT } from "@/lib/constants";
import {
  parseSwapFromTransaction,
  type PumpfunTransaction,
} from "@/services/market/candles";

interface TxMeta {
  err: unknown;
  blockTime: number | null;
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
}

interface ParsedAccount {
  pubkey: PublicKey;
}

type MessageAccount = ParsedAccount | string | PublicKey;

interface ParsedTransaction {
  meta: TxMeta | null;
  blockTime: number | null;
  transaction: {
    message: {
      accountKeys?: MessageAccount[];
      staticAccountKeys?: MessageAccount[];
    };
  };
}

// The RPC returns account keys as base58 strings; the shared parser expects
// web3.js-shaped keys ({ toBase58() }). Adapt without copying the parser.
function toPumpfunTx(raw: ParsedTransaction): PumpfunTransaction {
  const keys = messageKeys(raw.transaction.message);
  return {
    meta: raw.meta as PumpfunTransaction["meta"],
    blockTime: raw.blockTime,
    transaction: {
      message: {
        staticAccountKeys: keys.map((k) => ({ toBase58: () => k })),
      },
    },
  };
}

function messageKeys(message: {
  accountKeys?: MessageAccount[];
  staticAccountKeys?: MessageAccount[];
}): string[] {
  const accounts = message.accountKeys ?? message.staticAccountKeys ?? [];
  return accounts.map((k) => {
    if (typeof k === "string") return k;
    if (k instanceof PublicKey) return k.toBase58();
    const pubkey = (k as ParsedAccount).pubkey;
    return typeof pubkey === "string"
      ? pubkey
      : pubkey instanceof PublicKey
        ? pubkey.toBase58()
        : String(pubkey);
  });
}

export interface RecentTradesResult {
  status: "ready" | "error" | "unavailable";
  trades: Trade[];
  available: boolean;
  error?: string;
}

const RPC_TIMEOUT_MS = 10_000;
const HISTORY_PAGE_SIZE = 100;
const HISTORY_MAX_SIGNATURES = 500;

interface RpcSignature {
  signature: string;
  blockTime: number | null;
}

// Signs the outcome of a single RPC call so the caller can retry only when
// every endpoint gave a definitive (non-transient) answer.
type RpcOutcome<T> =
  | { ok: true; value: T | null; rateLimited: boolean }
  | { ok: false; rateLimited: boolean };

async function rpcPost<T>(
  url: string,
  method: string,
  params: unknown[],
  externalSignal?: AbortSignal
): Promise<RpcOutcome<T>> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), RPC_TIMEOUT_MS);
  const onExternalAbort = () => controller.abort();
  externalSignal?.addEventListener("abort", onExternalAbort, { once: true });
  try {
    const response = await fetch(url, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
      signal: controller.signal,
    });
    clearTimeout(timeout);
    externalSignal?.removeEventListener("abort", onExternalAbort);
    if (!response.ok) {
      return { ok: false, rateLimited: response.status === 429 };
    }
    const json = (await response.json().catch(() => null)) as {
      result?: T | null;
      error?: { code?: number; message?: string } | null;
    } | null;
    if (json && json.result !== undefined && json.result !== null) {
      return { ok: true, value: json.result, rateLimited: false };
    }
    if (json && json.error) {
      const code = json.error.code;
      return {
        ok: false,
        rateLimited: code === 429 || (typeof code === "number" && code >= 429 && code < 499 && json.error.message?.includes("429")) || json.error.message?.includes("429") === true,
      };
    }
    return { ok: true, value: null, rateLimited: false };
  } catch {
    clearTimeout(timeout);
    externalSignal?.removeEventListener("abort", onExternalAbort);
    return { ok: false, rateLimited: false };
  }
}

// Fire the same RPC at every endpoint and resolve with the first usable
// result, aborting the losers. The previous Promise.all waited for the
// *slowest* endpoint every time, so a single 10s-timeout provider dominated
// cold latency even when Helius had answered in ~400ms.
async function raceFirstUsable<T>(
  urls: string[],
  method: string,
  params: unknown[],
  usable: (value: T) => boolean
): Promise<T | null> {
  return new Promise<T | null>((resolve) => {
    if (urls.length === 0) {
      resolve(null);
      return;
    }
    const controller = new AbortController();
    let settled = 0;
    for (const url of urls) {
      rpcPost<T>(url, method, params, controller.signal).then((outcome) => {
        settled++;
        if (
          outcome.ok &&
          outcome.value !== undefined &&
          outcome.value !== null &&
          usable(outcome.value)
        ) {
          controller.abort();
          resolve(outcome.value);
          return;
        }
        if (settled === urls.length) {
          resolve(null);
        }
      });
    }
  });
}

async function fetchSignaturesResilient(
  address: string,
  onPage: (sig: RpcSignature) => void
): Promise<void> {
  const urls = getServerRpcUrls();
  let before: string | undefined;

  for (
    let page = 0;
    page < Math.ceil(HISTORY_MAX_SIGNATURES / HISTORY_PAGE_SIZE);
    page++
  ) {
    const value = await raceFirstUsable<
      Array<{ signature: string; blockTime?: number | null }>
    >(
      urls,
      "getSignaturesForAddress",
      [address, { limit: HISTORY_PAGE_SIZE, before }],
      (v) => Array.isArray(v) && v.length > 0
    );

    if (!value || value.length === 0) break;

    const seen = new Set<string>();
    const pageSigs: RpcSignature[] = [];
    for (const raw of value) {
      if (!raw || !raw.signature || seen.has(raw.signature)) continue;
      seen.add(raw.signature);
      pageSigs.push({
        signature: raw.signature,
        blockTime: raw.blockTime ?? null,
      });
    }

    pageSigs.sort((a, b) => (b.blockTime ?? 0) - (a.blockTime ?? 0));
    if (pageSigs.length === 0) break;
    pageSigs.forEach(onPage);

    const lastSignature = pageSigs[pageSigs.length - 1].signature;
    if (lastSignature === before) break;
    before = lastSignature;
  }
}

async function fetchTransactionResilient(
  signature: string
): Promise<{ tx: ParsedTransaction | null; unavailable: boolean }> {
  const urls = getServerRpcUrls();

  for (let attempt = 0; attempt < 3; attempt++) {
    const tx = await raceFirstUsable<ParsedTransaction>(
      urls,
      "getTransaction",
      [
        signature,
        {
          maxSupportedTransactionVersion: 0,
          commitment: "confirmed",
          encoding: "jsonParsed",
        },
      ],
      (v) => v !== null
    );

    if (tx) return { tx, unavailable: false };

    await new Promise((r) => setTimeout(r, 250 * (attempt + 1) * (attempt + 1)));
  }

  return { tx: null, unavailable: true };
}

const SNAPSHOT_TTL_MS = 30_000;
const ERROR_TTL_MS = 5_000;

interface CacheEntry {
  promise: Promise<RecentTradesResult>;
  expiresAt: number;
}

let snapshotCache: CacheEntry | null = null;

// Bust any cached snapshot. Called after a new trade lands so the next
// read reflects it immediately instead of up to SNAPSHOT_TTL_MS later.
export function invalidateTradesCache(): void {
  snapshotCache = null;
}

export interface FetchRecentTradesOptions {
  forceRefresh?: boolean;
}

export async function fetchRecentTrades(
  opts?: FetchRecentTradesOptions
): Promise<RecentTradesResult> {
  const now = Date.now();

  if (
    !opts?.forceRefresh &&
    snapshotCache &&
    now < snapshotCache.expiresAt
  ) {
    return snapshotCache.promise;
  }

  const promise = scanRecentTrades().then((result) => {
    snapshotCache = {
      promise,
      expiresAt: now + (result.status === "ready" ? SNAPSHOT_TTL_MS : ERROR_TTL_MS),
    };
    return result;
  });

  snapshotCache = { promise, expiresAt: now + ERROR_TTL_MS };

  return promise;
}

async function scanRecentTrades(): Promise<RecentTradesResult> {
  try {
    const curvePda = bondingCurvePda(new PublicKey(MULO_MINT)).toBase58();

    const signatures: RpcSignature[] = [];
    await fetchSignaturesResilient(curvePda, (sig) => {
      signatures.push(sig);
    });

    const trades: Trade[] = [];
    const seen = new Set<string>();

    const CONCURRENCY = 6;
    for (let cursor = 0; cursor < signatures.length; cursor += CONCURRENCY) {
      const batch = signatures.slice(cursor, cursor + CONCURRENCY);

      const parsed = await Promise.all(
        batch.map(async (sigInfo) => {
          if (seen.has(sigInfo.signature)) return null;
          seen.add(sigInfo.signature);

          const { tx } = await fetchTransactionResilient(sigInfo.signature);
          if (!tx) return null;

          try {
            const swap = parseSwapFromTransaction(
              toPumpfunTx(tx),
              curvePda,
              sigInfo.blockTime
            );
            if (!swap || !swap.wallet) return null;

            return {
              signature: sigInfo.signature,
              side: swap.side,
              amountSol: swap.amountSol,
              amountMulo: swap.amountMulo,
              wallet: swap.wallet,
              time: swap.time,
              confirmed: true,
            } as Trade;
          } catch (err) {
            console.error("Failed to parse transaction:", err);
            return null;
          }
        })
      );

      for (const trade of parsed) {
        if (trade) trades.push(trade);
      }
    }

    trades.sort((a, b) => (b.time ?? 0) - (a.time ?? 0));
    return {
      status: "ready",
      trades,
      available: true,
    };
  } catch (err) {
    console.error("Trade feed failed:", err);
    return {
      status: "unavailable",
      trades: [],
      available: true,
      error: "Trade feed temporarily unavailable.",
    };
  }
}