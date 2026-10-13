import { assertServerOnly } from "@/lib/server-safe";
import { PublicKey } from "@solana/web3.js";
import { getServerConnection } from "@/services/solana/server";
import { readBondingCurve, buildPumpFunMarket } from "@/lib/trading/pumpfun/curve";
import { MULOCOIN } from "@/lib/mulocoin";
import { MULO_MINT } from "@/lib/constants";

assertServerOnly();

const BUY_PROOF_MAX_AGE_MS = 90 * 24 * 60 * 60 * 1000;

/** True once the pump.fun bonding curve reports completion (graduation). */
export async function isCurveGraduated(): Promise<boolean> {
  try {
    const connection = getServerConnection();
    const curve = await readBondingCurve(connection, new PublicKey(MULO_MINT));
    return curve.state?.complete === true;
  } catch {
    return false;
  }
}

/** Curve progress snapshot for redemption gating display. */
export async function curveProgress(): Promise<{ currentSol: number; targetSol: number; pct: number } | null> {
  try {
    const connection = getServerConnection();
    const curve = await readBondingCurve(connection, new PublicKey(MULO_MINT));
    if (!curve.state) return null;
    const market = buildPumpFunMarket(curve.state, MULO_MINT, curve.bondingCurve);
    return {
      currentSol: market.realSolReserves,
      targetSol: MULOCOIN.graduationTargetSol,
      pct: Math.min(100, (market.realSolReserves / MULOCOIN.graduationTargetSol) * 100),
    };
  } catch {
    return null;
  }
}

/** Total MULO (ui amount) held across all token accounts of a wallet. */
export async function getMuloBalanceUi(wallet: PublicKey): Promise<number> {
  const connection = getServerConnection();
  const { value } = await connection.getParsedTokenAccountsByOwner(wallet, {
    mint: new PublicKey(MULOCOIN.mint),
  });
  let total = 0;
  for (const entry of value) {
    const info = entry.account.data.parsed?.info?.tokenAmount?.uiAmount;
    if (typeof info === "number" && Number.isFinite(info)) total += info;
  }
  return total;
}

export interface BuyProof {
  ok: boolean;
  reason?: string;
  muloReceived?: number;
  solSpent?: number;
}

/**
 * Verifies a buy-tx proof: the transaction must be confirmed and successful,
 * paid for by the wallet, spend SOL, and leave the wallet holding more MULO
 * afterwards than before. Rejects versioned/lookup-table proofs (account
 * indexes are unreadable there) rather than guessing.
 */
export async function verifyBuyTx(wallet: PublicKey, txSignature: string): Promise<BuyProof> {
  const connection = getServerConnection();
  const tx = await connection
    .getTransaction(txSignature, {
      commitment: "confirmed",
      maxSupportedTransactionVersion: 0,
    })
    .catch(() => null);
  if (!tx) {
    return { ok: false, reason: "Transaction not found on-chain." };
  }
  if (tx.meta?.err) {
    return { ok: false, reason: "Transaction failed on-chain." };
  }
  if (tx.blockTime !== undefined && tx.blockTime !== null) {
    if (Date.now() - tx.blockTime * 1000 > BUY_PROOF_MAX_AGE_MS) {
      return { ok: false, reason: "Proof is older than 90 days." };
    }
  }

  const message = tx.transaction.message;
  const accountKeys =
    "accountKeys" in message
      ? (message.accountKeys as { equals?: (other: PublicKey) => boolean; toBase58?: () => string }[])
      : null;
  if (!accountKeys) {
    return { ok: false, reason: "Unsupported transaction version for proof." };
  }
  const walletKey = wallet.toBase58();
  const payer = accountKeys[0]?.toBase58?.() ?? null;
  if (payer !== walletKey) {
    return { ok: false, reason: "Wallet did not pay for this transaction." };
  }

  const meta = tx.meta;
  if (!meta) return { ok: false, reason: "Transaction metadata unavailable." };
  const solSpentLamports = (meta.preBalances?.[0] ?? 0) - (meta.postBalances?.[0] ?? 0);
  if (solSpentLamports <= 0) {
    return { ok: false, reason: "No SOL spent in this transaction." };
  }

  const before = new Map<number, bigint>();
  const after = new Map<number, bigint>();
  for (const b of meta.preTokenBalances ?? []) {
    if (b.mint === MULOCOIN.mint && b.owner === walletKey && b.accountIndex !== undefined) {
      before.set(b.accountIndex, BigInt(b.uiTokenAmount.amount));
    }
  }
  for (const b of meta.postTokenBalances ?? []) {
    if (b.mint === MULOCOIN.mint && b.owner === walletKey && b.accountIndex !== undefined) {
      after.set(b.accountIndex, BigInt(b.uiTokenAmount.amount));
    }
  }
  let delta = BigInt(0);
  for (const [index, post] of after) {
    delta += post - (before.get(index) ?? BigInt(0));
  }
  if (delta <= BigInt(0)) {
    return { ok: false, reason: "Wallet received no MULO in this transaction." };
  }

  return {
    ok: true,
    muloReceived: Number(delta) / 10 ** MULOCOIN.decimals,
    solSpent: solSpentLamports / 1e9,
  };
}
