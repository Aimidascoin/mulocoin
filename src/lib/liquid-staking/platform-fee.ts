// Platform fee math and the on-chain instruction that collects it.
//
// The fee is a plain SOL transfer (or two, for the buyback split) appended to
// the SAME deposit transaction. It is disclosed in the UI before signing, it is
// additional to the amount being staked, and it is never charged on exits.
// Nothing here signs or sends anything — it only builds instructions.

import {
  LAMPORTS_PER_SOL,
  PublicKey,
  SystemProgram,
  type TransactionInstruction,
} from "@solana/web3.js";
import {
  getLiquidStakingRevenueConfig,
  type LiquidStakingRevenueConfig,
} from "@/lib/liquid-staking/revenue-config";

export interface PlatformFeeSplit {
  /** Total platform fee for this deposit, in lamports. */
  totalLamports: number;
  /** Portion sent to the operating treasury. */
  treasuryLamports: number;
  /** Portion sent to the MULO buyback wallet. */
  buybackLamports: number;
  enabled: boolean;
}

const ZERO: PlatformFeeSplit = {
  totalLamports: 0,
  treasuryLamports: 0,
  buybackLamports: 0,
  enabled: false,
};

/** Calculate the disclosed fee for a deposit amount, in lamports. */
export function computePlatformFee(
  amountLamports: number,
  config: LiquidStakingRevenueConfig = getLiquidStakingRevenueConfig()
): PlatformFeeSplit {
  if (!config.enabled || !Number.isFinite(amountLamports) || amountLamports <= 0) {
    return ZERO;
  }
  const totalLamports = Math.round((amountLamports * config.feeBps) / 10_000);
  if (totalLamports <= 0) return ZERO;

  const separateBuyback =
    config.buybackAddress !== config.treasuryAddress && config.buybackShare > 0;
  const buybackLamports = separateBuyback
    ? Math.floor(totalLamports * config.buybackShare)
    : 0;
  return {
    totalLamports,
    treasuryLamports: totalLamports - buybackLamports,
    buybackLamports,
    enabled: true,
  };
}

/** Lamports -> SOL, for receipts/UI only. */
export function feeLamportsToSol(lamports: number): number {
  return lamports / LAMPORTS_PER_SOL;
}

export interface BuildFeeInstructionsParams {
  payer: PublicKey;
  split: PlatformFeeSplit;
  treasuryAddress: string;
  buybackAddress: string;
}

/**
 * Build the fee transfer instructions. An invalid configured address disables
 * the fee rather than risking a transfer to a wrong/unusable account.
 */
export function buildPlatformFeeInstructions({
  payer,
  split,
  treasuryAddress,
  buybackAddress,
}: BuildFeeInstructionsParams): TransactionInstruction[] {
  if (!split.enabled || split.totalLamports <= 0) return [];

  let treasury: PublicKey;
  let buyback: PublicKey | null = null;
  try {
    treasury = new PublicKey(treasuryAddress);
    if (split.buybackLamports > 0) buyback = new PublicKey(buybackAddress);
  } catch {
    return [];
  }

  const instructions: TransactionInstruction[] = [];
  if (buyback && !buyback.equals(treasury)) {
    instructions.push(
      SystemProgram.transfer({
        fromPubkey: payer,
        toPubkey: treasury,
        lamports: split.treasuryLamports,
      })
    );
    instructions.push(
      SystemProgram.transfer({
        fromPubkey: payer,
        toPubkey: buyback,
        lamports: split.buybackLamports,
      })
    );
  } else {
    instructions.push(
      SystemProgram.transfer({
        fromPubkey: payer,
        toPubkey: treasury,
        lamports: split.totalLamports,
      })
    );
  }
  return instructions;
}
