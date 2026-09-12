import type { Trade, TradeSide } from "@/types";
import { PublicKey } from "@solana/web3.js";
import { bondingCurvePda } from "@/lib/trading/pumpfun/constants";
import { getServerConnection } from "@/services/solana/server";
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

interface ParsedTransaction {
  meta: TxMeta | null;
  blockTime: number | null;
  transaction: {
    message: {
      accountKeys?: ParsedAccount[];
      staticAccountKeys?: PublicKey[];
    };
  };
}

function messageKeys(message: {
  accountKeys?: ParsedAccount[];
  staticAccountKeys?: PublicKey[];
}): PublicKey[] {
  if (message.accountKeys) return message.accountKeys.map((k) => k.pubkey);
  return message.staticAccountKeys ?? [];
}

export interface RecentTradesResult {
  status: "ready" | "error" | "unavailable";
  trades: Trade[];
  available: boolean;
  error?: string;
}

const PUMP_PROGRAM = "6EF8rrecthR5Dkzon8Nwu78hRvfCKubJ14M5uBEwF6P";

function asAmount(value: string): number {
  const n = Number(value);
  return Number.isNaN(n) ? 0 : n;
}

export async function fetchRecentTrades(): Promise<RecentTradesResult> {
  let connection;
  try {
    connection = getServerConnection();
  } catch (err) {
    console.error("Connection error:", err);
    return { status: "error", trades: [], available: true };
  }

  try {
    const curvePda = bondingCurvePda(new PublicKey(MULO_MINT)).toBase58();
    const signatures = await connection.getSignaturesForAddress(
      new PublicKey(curvePda),
      { limit: 40 }
    );

    const trades: Trade[] = [];
    const seen = new Set<string>();

    for (const sigInfo of signatures) {
      if (seen.has(sigInfo.signature)) continue;
      seen.add(sigInfo.signature);

      try {
        const tx = (await connection.getTransaction(sigInfo.signature, {
          maxSupportedTransactionVersion: 0,
        })) as ParsedTransaction | null;

        if (!tx || !tx.meta || tx.meta.err) continue;

        const logs =
          (tx as unknown as { meta: { logMessages?: string[] } | null }).meta
            ?.logMessages ?? [];
        const pumpSwap =
          logs.some((l) => l.includes(`Program ${PUMP_PROGRAM} invoke`)) &&
          logs.some((l) =>
            /Program log: Instruction: (Buy|Sell)/.test(l)
          );
        if (!pumpSwap) continue;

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
        if (!trader || amountMulo === 0) continue;

        const traderDelta = deltas.get(trader) ?? 0;
        const side: TradeSide = traderDelta > 0 ? "buy" : "sell";

        const keys = messageKeys(tx.transaction.message);
        const traderIndex = keys.findIndex((k) => k.toBase58() === trader);
        let amountSolLamports = 0;
        if (traderIndex >= 0) {
          amountSolLamports =
            (meta.postBalances[traderIndex] ?? 0) -
            (meta.preBalances[traderIndex] ?? 0);
        }
        const amountSol = Math.abs(amountSolLamports) / 1e9;

        trades.push({
          signature: sigInfo.signature,
          side,
          amountSol: amountSol > 0 ? amountSol : null,
          amountMulo: amountMulo / 10 ** MULOCOIN.decimals,
          wallet: trader,
          time: ((tx.blockTime ?? sigInfo.blockTime) ?? 0) * 1000,
          confirmed: true,
        });
      } catch (err) {
        console.error("Failed to parse transaction:", err);
      }
    }

    trades.sort((a, b) => (b.time ?? 0) - (a.time ?? 0));
    return {
      status: "ready",
      trades: trades.slice(0, 10),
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