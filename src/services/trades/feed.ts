import type { Trade, TradeSide } from "@/types";
import { PublicKey } from "@solana/web3.js";
import { bondingCurvePda } from "@/lib/trading/pumpfun/constants";
import { getServerRpcUrls } from "@/services/solana/server";
import { MULOCOIN } from "@/lib/mulocoin";
import { MULO_MINT } from "@/lib/constants";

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

const PUMP_PROGRAM = "6EF8rrecthR5Dkzon8Nwu78hRvfCKubJ14M5uBEwF6P";

const HISTORY_PAGE_SIZE = 100;
const HISTORY_MAX_SIGNATURES = 500;

function asAmount(value: string): number {
  const n = Number(value);
  return Number.isNaN(n) ? 0 : n;
}

const RPC_TIMEOUT_MS = 10_000;

interface RpcSignature {
  signature: string;
  blockTime: number | null;
}

// Signs the outcome of a single RPC call so the caller can retry only when
// every endpoint gave a definitive (non-transient) answer.
type RpcOutcome<T> =
  | { ok: true; value: T | null; rateLimited: boolean }
  | { ok: false; rateLimited: boolean };

async function rpcPost<T>(url: string, method: string, params: unknown[]): Promise<RpcOutcome<T>> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), RPC_TIMEOUT_MS);
  try {
    const response = await fetch(url, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
      signal: controller.signal,
    });
    clearTimeout(timeout);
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
    return { ok: false, rateLimited: false };
  }
}

function isDefinitiveNullOutcome<T>(outcome: RpcOutcome<T>): boolean {
  return outcome.ok && outcome.value === null;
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
    const outcomes = await Promise.all(
      urls.map((url) =>
        rpcPost<Array<{ signature: string; blockTime?: number | null }>>(
          url,
          "getSignaturesForAddress",
          [address, { limit: HISTORY_PAGE_SIZE, before }]
        )
      )
    );

    const seen = new Set<string>();
    const union: RpcSignature[] = [];
    for (const outcome of outcomes) {
      if (!outcome.ok || !outcome.value) continue;
      for (const raw of outcome.value) {
        if (!raw || !raw.signature || seen.has(raw.signature)) continue;
        seen.add(raw.signature);
        union.push({ signature: raw.signature, blockTime: raw.blockTime ?? null });
      }
    }

    union.sort((a, b) => (b.blockTime ?? 0) - (a.blockTime ?? 0));
    if (union.length === 0) break;
    union.forEach(onPage);

    const lastSignature = union[union.length - 1].signature;
    if (lastSignature === before) break;
    before = lastSignature;
  }
}

async function fetchTransactionResilient(
  signature: string
): Promise<{ tx: ParsedTransaction | null; unavailable: boolean }> {
  const urls = getServerRpcUrls();

  for (let attempt = 0; attempt < 3; attempt++) {
    const outcomes = await Promise.all(
      urls.map((url) =>
        rpcPost<ParsedTransaction>(url, "getTransaction", [
          signature,
          { maxSupportedTransactionVersion: 0, commitment: "confirmed" },
        ])
      )
    );

    for (const outcome of outcomes) {
      if (outcome.ok && outcome.value) return { tx: outcome.value, unavailable: false };
    }

    const anyRateLimited = outcomes.some((o) => o.rateLimited);
    const allDefinitiveNull =
      outcomes.length > 0 &&
      outcomes.every((o) => isDefinitiveNullOutcome(o));

    if (!anyRateLimited && allDefinitiveNull) break;
    if (outcomes.some((o) => !o.ok)) {
      await new Promise((r) => setTimeout(r, 250 * (attempt + 1) * (attempt + 1)));
    } else if (!anyRateLimited) {
      break;
    }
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
            if (!tx.meta || tx.meta.err) return null;

            const logs =
              (tx as unknown as { meta: { logMessages?: string[] } | null })
                .meta?.logMessages ?? [];
            const pumpSwap =
              logs.some((l) => l.includes(`Program ${PUMP_PROGRAM} invoke`)) &&
              logs.some((l) =>
                /Program log: Instruction: (Buy|Sell)/.test(l)
              );
            if (!pumpSwap) return null;

            const meta = tx.meta;

            const deltas = new Map<string, number>();
            for (const post of meta.postTokenBalances) {
              if (post.mint !== MULOCOIN.mint || !post.owner) continue;
              const pre = meta.preTokenBalances.find(
                (b) => b.accountIndex === post.accountIndex
              );
              const delta =
                asAmount(post.uiTokenAmount.amount) -
                (pre ? asAmount(pre.uiTokenAmount.amount) : 0);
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
            if (!trader || amountMulo === 0) return null;

            const traderDelta = deltas.get(trader) ?? 0;
            const side: TradeSide = traderDelta > 0 ? "buy" : "sell";

            const keys = messageKeys(tx.transaction.message);
            const traderIndex = keys.findIndex((k) => k === trader);
            let amountSolLamports = 0;
            if (traderIndex >= 0) {
              amountSolLamports =
                (meta.postBalances[traderIndex] ?? 0) -
                (meta.preBalances[traderIndex] ?? 0);
            }
            const amountSol = Math.abs(amountSolLamports) / 1e9;

            return {
              signature: sigInfo.signature,
              side,
              amountSol: amountSol > 0 ? amountSol : null,
              amountMulo: amountMulo / 10 ** MULOCOIN.decimals,
              wallet: trader,
              time: ((tx.blockTime ?? sigInfo.blockTime) ?? 0) * 1000,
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