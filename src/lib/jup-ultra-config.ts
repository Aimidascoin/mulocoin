import { assertServerOnly } from "@/lib/server-safe";
import { PublicKey } from "@solana/web3.js";

assertServerOnly();

export interface JupiterUltraConfig {
  enabled: boolean;
  configured: boolean;
  apiKeyMissing: boolean;
  referralAccountMissing: boolean;
  referralAccount: string;
  referralFeeBps: number;
  pricingEnabled: boolean;
  takerFeeBps: number;
}

let cached: JupiterUltraConfig | null = null;

export const JUPITER_ULTRA_BASE_URL = (
  process.env.JUPITER_ULTRA_BASE_URL || "https://api.jup.ag/ultra/v1"
).replace(/\/+$/, "");

export const JUPITER_ULTRA_TIMEOUT_MS = 15_000;

const DEFAULT_REFERRAL_FEE_BPS = 50;
const MIN_REFERRAL_FEE_BPS = 50;
const MAX_REFERRAL_FEE_BPS = 255;

function validPubkey(value: string): boolean {
  try {
    new PublicKey(value);
    return true;
  } catch {
    return false;
  }
}

export function getJupiterUltraConfig(): JupiterUltraConfig {
  if (cached) return cached;

  const enabled = process.env.JUPITER_ULTRA_ENABLED === "1";
  const apiKey = process.env.JUPITER_ULTRA_API_KEY?.trim() ?? "";
  const referralAccount =
    process.env.JUPITER_ULTRA_REFERRAL_ACCOUNT?.trim() ?? "";

  const parsedFee = Number(process.env.JUPITER_ULTRA_REFERRAL_FEE_BPS ?? 0);
  const referralFeeBps = Number.isFinite(parsedFee)
    ? Math.min(
        MAX_REFERRAL_FEE_BPS,
        Math.max(MIN_REFERRAL_FEE_BPS, Math.round(parsedFee))
      )
    : DEFAULT_REFERRAL_FEE_BPS;

  const takerFeeBps = Number.isFinite(parsedFee)
    ? referralFeeBps
    : DEFAULT_REFERRAL_FEE_BPS;

  cached = {
    enabled,
    configured: enabled && apiKey.length > 0 && validPubkey(referralAccount),
    apiKeyMissing: apiKey.length === 0,
    referralAccountMissing: !validPubkey(referralAccount),
    referralAccount,
    referralFeeBps,
    pricingEnabled: enabled,
    takerFeeBps,
  };
  return cached;
}

export function invalidateJupiterUltraConfig(): void {
  cached = null;
}