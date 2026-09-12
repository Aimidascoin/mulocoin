import { PublicKey } from "@solana/web3.js";
import { bondingCurvePda } from "@/lib/trading/pumpfun/constants";
import { getServerConnection } from "@/services/solana/server";
import { MULOCOIN } from "@/lib/mulocoin";
import { MULO_MINT } from "@/lib/constants";
import {
  computeTradeStats,
  type TradeRow,
} from "@/lib/trades-stats";

interface TxMeta {
  err: unknown;
  blockTime: number | null;
  preBalances: number[];
  postBalances: number[];
  preTokenBalances: Array<{
    mint: string;
    owner?: string;
    uiTokenAmount: { amount: string; decimals: number };
  }>;
  postTokenBalances: Array<{
    mint: string;
    owner?: string;
    uiTokenAmount: { amount: string; decimals: number };
  }>;
}

interface ParsedTransaction {
  meta: TxMeta | null;
  blockTime: number | null;
  transaction: {
    message: {
      accountKeys?: { pubkey: PublicKey }[];
      staticAccountKeys?: PublicKey[];
    };
  };
}

const PUMP_PROGRAM = "6EF8rrecthR5Dkzon8Nwu78hRvfCKubJ14M5uBEwF6P";

function messageKeys(message: {
  accountKeys?: { pubkey: PublicKey }[];
  staticAccountKeys?: PublicKey[];
}): PublicKey[] {
  if (message.accountKeys) return message.accountKeys.map((k) => k.pubkey);
  return message.staticAccountKeys ?? [];
}

function asAmount(value: string): number {
  const n = Number(value);
  return Number.isNaN(n) ? 0 : n;
}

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
      { limit: 20 }
    );

    const trades: TradeRow[] = [];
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
          logs.some((l) => /Program log: Instruction: (Buy|Sell)/.test(l));
        if (!pumpSwap) continue;

        const meta = tx.meta;

        const deltas = new Map<string, number>();
        for (const post of meta.postTokenBalances) {
          if (post.mint !== MULOCOIN.mint || !post.owner) continue;
          const pre = meta.preTokenBalances.find((b) => b.owner === post.owner);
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
        const side: "buy" | "sell" = traderDelta > 0 ? "buy" : "sell";

        const keys = messageKeys(tx.transaction.message);
        const traderIndex = keys.findIndex((k) => k.toBase58() === trader);
        let amountSol = 0;
        if (traderIndex >= 0) {
          amountSol =
            Math.abs(
              (meta.postBalances[traderIndex] ?? 0) -
                (meta.preBalances[traderIndex] ?? 0)
            ) / 1e9;
        }
        if (amountSol <= 0) continue;

        trades.push({
          side,
          amountSol,
          amountMulo: amountMulo / 10 ** MULOCOIN.decimals,
          time: ((tx.blockTime ?? sigInfo.blockTime) ?? 0) * 1000,
          wallet: trader,
        });
      } catch (err) {
        console.error("Failed to parse transaction:", err);
      }
    }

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