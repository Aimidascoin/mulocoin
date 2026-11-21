// Public, disclosed configuration for MuloCoin's liquid-staking revenue.
//
// The platform fee is part of the SAME transaction the wallet signs — MuloCoin
// never takes custody and the backend never moves user funds. Every value here
// is intentionally public: the deposit screen must show exactly what a user is
// charged and where it goes before they sign.
//
// Environment (all optional, safe to expose):
//   NEXT_PUBLIC_LIQUID_STAKING_FEE_BPS       default 10  (0.10%); 0 disables
//   NEXT_PUBLIC_LIQUID_STAKING_TREASURY       default creator wallet
//   NEXT_PUBLIC_LIQUID_STAKING_BUYBACK_WALLET default treasury
//   NEXT_PUBLIC_MARINADE_REFERRAL_CODE        Marinade referral account pubkey
//   NEXT_PUBLIC_JITO_REFERRAL_ACCOUNT         wallet whose JitoSOL ATA earns referral fees
//
// Hard cap of 100 bps (1%) protects against a configuration typo overcharging
// users. Withdrawals are NEVER charged a platform fee.

import { MULOCOIN } from "@/lib/mulocoin";

const MAX_FEE_BPS = 100;

/**
 * Share of the ALREADY DISCLOSED platform fee that is paid to a verified user
 * referrer. It does not increase the fee: 25% of 0.10% = 0.025% of the deposit.
 */
export const REFERRAL_SHARE_OF_FEE = 0.25;

export interface LiquidStakingRevenueConfig {
  /** Basis points charged on deposits only (100 bps = 1%). */
  feeBps: number;
  /** Human-readable percent, e.g. 0.1 for 0.1%. */
  feePct: number;
  enabled: boolean;
  treasuryAddress: string;
  buybackAddress: string;
  /** Share of the fee routed to the MULO buyback wallet (0..1). */
  buybackShare: number;
  /** Buyback share expressed in basis points of the DEPOSIT. */
  buybackBps: number;
  /** Share of the fee paid directly to a verified user referrer (0..1). */
  referralShare: number;
  marinadeReferralCode: string | null;
  jitoReferralAccount: string | null;
}

function parseBps(raw: string | undefined, fallback: number): number {
  const n = Number(raw);
  if (!Number.isFinite(n) || n < 0) return fallback;
  return Math.min(MAX_FEE_BPS, Math.floor(n));
}

function clean(value: string | undefined, fallback: string): string {
  const trimmed = value?.trim();
  return trimmed && trimmed.length > 0 ? trimmed : fallback;
}

function cleanOptional(value: string | undefined): string | null {
  const trimmed = value?.trim();
  return trimmed && trimmed.length > 0 ? trimmed : null;
}

/** Read the current configuration. Cheap enough to call on every render. */
export function getLiquidStakingRevenueConfig(): LiquidStakingRevenueConfig {
  const feeBps = parseBps(process.env.NEXT_PUBLIC_LIQUID_STAKING_FEE_BPS, 10);
  const treasuryAddress = clean(
    process.env.NEXT_PUBLIC_LIQUID_STAKING_TREASURY,
    MULOCOIN.creatorWallet
  );
  const buybackAddress = clean(
    process.env.NEXT_PUBLIC_LIQUID_STAKING_BUYBACK_WALLET,
    treasuryAddress
  );
  const buybackShare = MULOCOIN.buybackFeeShare;

  return {
    feeBps,
    feePct: feeBps / 100,
    enabled: feeBps > 0,
    treasuryAddress,
    buybackAddress,
    buybackShare,
    buybackBps: Math.floor(feeBps * buybackShare),
    referralShare: REFERRAL_SHARE_OF_FEE,
    marinadeReferralCode: cleanOptional(process.env.NEXT_PUBLIC_MARINADE_REFERRAL_CODE),
    jitoReferralAccount: cleanOptional(process.env.NEXT_PUBLIC_JITO_REFERRAL_ACCOUNT),
  };
}
