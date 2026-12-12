/**
 * Premium eligibility gathering (server-only).
 *
 * Stake leg: native delegated SOL (stake accounts authorized by the wallet)
 * plus liquid SOL equivalents (Marinade + Jito positions). Hold leg: total
 * MULO across the wallet's token accounts. Each leg fails soft to 0 / null
 * so one unreadable provider never blocks the other leg — but a failed
 * read also never grants eligibility by itself.
 */

import { assertServerOnly } from "@/lib/server-safe";
import { LAMPORTS_PER_SOL, PublicKey, StakeProgram } from "@solana/web3.js";
import { getServerConnection } from "@/services/solana/server";
import { getLiquidStakingAdapter } from "@/services/liquid-staking";
import { getMuloBalanceUi } from "@/lib/rewards/verify";
import { getPremiumConfig } from "@/lib/premium/config";
import {
  evaluatePremiumEligibility,
  type PremiumEligibility,
} from "@/lib/premium/eligibility";

assertServerOnly();

const RENT_RESERVE_LAMPORTS = 2_282_880;

async function liquidStakeSol(wallet: string): Promise<number> {
  let total = 0;
  for (const providerId of ["marinade", "jito"] as const) {
    try {
      const position = await getLiquidStakingAdapter(providerId).getPosition({
        network: "mainnet-beta",
        wallet,
      });
      const value = Number(position?.solEquivalent);
      if (Number.isFinite(value) && value > 0) total += value;
    } catch {
      // Leg unavailable counts as zero; the other leg may still qualify.
    }
  }
  return total;
}

async function nativeStakeSol(wallet: PublicKey): Promise<number> {
  try {
    const connection = getServerConnection();
    const accounts = await connection.getParsedProgramAccounts(
      StakeProgram.programId,
      {
        filters: [{ memcmp: { offset: 8, bytes: wallet.toBase58() } }],
      }
    );
    let lamports = 0;
    for (const account of accounts) {
      const parsed = (
        account.account.data as {
          parsed?: {
            type?: string;
            info?: { stake?: { delegation?: { stake?: number } } };
          };
        }
      ).parsed;
      const delegated = parsed?.info?.stake?.delegation?.stake;
      if (parsed?.type === "stake" && typeof delegated === "number") {
        lamports += delegated;
      } else {
        lamports += Math.max(0, account.account.lamports - RENT_RESERVE_LAMPORTS);
      }
    }
    return lamports / LAMPORTS_PER_SOL;
  } catch {
    return 0;
  }
}

export async function checkPremiumEligibility(
  wallet: string
): Promise<PremiumEligibility> {
  const config = getPremiumConfig();
  const pubkey = new PublicKey(wallet);
  const [liquidSol, nativeSol, muloBalance] = await Promise.all([
    liquidStakeSol(wallet),
    nativeStakeSol(pubkey),
    getMuloBalanceUi(pubkey).catch(() => null),
  ]);
  return evaluatePremiumEligibility({
    stakeSol: liquidSol + nativeSol,
    muloBalance,
    minStakeSol: config.minStakeSol,
    minMuloHold: config.minMuloHold,
  });
}
