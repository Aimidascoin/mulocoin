// Non-custodial user referrals for liquid staking.
//
// A referrer is paid a share of the ALREADY DISCLOSED platform fee as a plain
// SOL transfer inside the same transaction the depositor signs. This module
// only validates addresses and builds/describes an on-chain memo — it never
// holds funds, schedules a later payout, or signs anything.
//
// The memo makes the referral auditable: anyone reading the signed deposit can
// see exactly which wallet was credited, without trusting our frontend.

import {
  PublicKey,
  SystemProgram,
  TransactionInstruction,
} from "@solana/web3.js";
import bs58 from "bs58";
import { MULOCOIN, MULO_BONDING_CURVE } from "@/lib/mulocoin";
import {
  JITO_ALLOWLIST,
  MARINADE_ALLOWLIST,
} from "@/lib/liquid-staking/security";
import {
  getLiquidStakingRevenueConfig,
  type LiquidStakingRevenueConfig,
} from "@/lib/liquid-staking/revenue-config";

/** Official Solana memo program — logs UTF-8 data, moves no funds. */
export const REFERRAL_MEMO_PROGRAM_ID =
  "MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr";

/** Marks a memo written by this referral program. */
export const REFERRAL_MEMO_PREFIX = "MULO_REFERRAL:";

/**
 * Addresses that may never receive a user referral. These are programs, PDAs,
 * mints, protocol accounts, or our own fee wallets — never user wallets.
 */
function blockedAddresses(config: LiquidStakingRevenueConfig): Set<string> {
  return new Set(
    [
      config.treasuryAddress,
      config.buybackAddress,
      MULOCOIN.creatorWallet,
      MULOCOIN.mint,
      MULO_BONDING_CURVE,
      MARINADE_ALLOWLIST.programId,
      MARINADE_ALLOWLIST.referralProgramId,
      MARINADE_ALLOWLIST.tokenMint,
      MARINADE_ALLOWLIST.mSolAuth,
      MARINADE_ALLOWLIST.reserveSol,
      JITO_ALLOWLIST.programId,
      JITO_ALLOWLIST.stakePool,
      JITO_ALLOWLIST.tokenMint,
      // The memo program id is an on-curve key, so isOnCurve alone is not
      // enough — name it and the system program explicitly.
      REFERRAL_MEMO_PROGRAM_ID,
      SystemProgram.programId.toBase58(),
    ].filter((a): a is string => typeof a === "string" && a.length > 0)
  );
}

/** True only for a parseable, on-curve wallet address (not a program/PDA). */
export function isOnCurveWallet(address: string): boolean {
  try {
    const pk = new PublicKey(address);
    return PublicKey.isOnCurve(pk.toBuffer());
  } catch {
    return false;
  }
}

/**
 * Canonicalize and validate a client-supplied referrer.
 *
 * Returns null for anything invalid, a program/PDA, a self-referral, or one of
 * our own fee/protocol addresses. A null result simply means "no referral" —
 * it never breaks or inflates the deposit.
 */
export function normalizeReferrer(
  raw: unknown,
  depositor: string,
  config: LiquidStakingRevenueConfig = getLiquidStakingRevenueConfig()
): string | null {
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 64) return null;
  if (!isOnCurveWallet(trimmed)) return null;

  let referrer: PublicKey;
  try {
    referrer = new PublicKey(trimmed);
  } catch {
    return null;
  }

  const canonical = referrer.toBase58();
  if (blockedAddresses(config).has(canonical)) return null;

  try {
    if (canonical === new PublicKey(depositor).toBase58()) return null;
  } catch {
    // A missing/invalid depositor cannot create a self-referral match.
  }

  return canonical;
}

/** The memo instruction added to a deposit transaction when a referral applies. */
export function buildReferralMemoInstruction(referrer: string): TransactionInstruction {
  return new TransactionInstruction({
    programId: new PublicKey(REFERRAL_MEMO_PROGRAM_ID),
    keys: [],
    data: Buffer.from(`${REFERRAL_MEMO_PREFIX}${referrer}`, "utf8"),
  });
}

/**
 * Decode a referral memo from an on-chain instruction's `data` field.
 * RPC-serialized instruction data is base58; in-memory/web3.js tests may pass
 * raw UTF-8 bytes or a string. Invalid/non-referral memos return null.
 */
export function parseReferralMemo(encoded: unknown): string | null {
  try {
    let text: string | null = null;
    if (typeof encoded === "string") {
      try {
        text = bs58.decode(encoded).toString("utf8");
      } catch {
        text = null;
      }
      if (!text || !text.startsWith(REFERRAL_MEMO_PREFIX)) text = encoded;
    } else if (encoded instanceof Uint8Array) {
      text = Buffer.from(encoded).toString("utf8");
    }
    if (!text || !text.startsWith(REFERRAL_MEMO_PREFIX)) return null;

    const address = text.slice(REFERRAL_MEMO_PREFIX.length).trim();
    if (!isOnCurveWallet(address)) return null;
    return new PublicKey(address).toBase58();
  } catch {
    return null;
  }
}
