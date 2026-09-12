import { assertServerOnly } from "@/lib/server-safe";
import { MULOCOIN } from "@/lib/mulocoin";
import { PUMP_FUN_PROGRAM_ID_STRING } from "@/lib/trading/pumpfun/constants";

assertServerOnly();

export interface PumpFunConfig {
  configured: boolean;
  provider: "pumpfun";
  programId: string;
  partnerAddress: string;
  partnerFeeRatio: number;
  partnerFeeFixed: number;
  priorityFee: number;
  feesEnabled: boolean;
}

let cached: PumpFunConfig | null = null;

export function getPumpFunConfig(): PumpFunConfig {
  if (cached) return cached;

  const configuredRatio = Number(process.env.PUMPAPI_PARTNER_FEE_RATIO);
  const ratio =
    Number.isFinite(configuredRatio) && configuredRatio > 0 ? configuredRatio : 0;
  const feeFixed = Number(process.env.PUMPAPI_PARTNER_FEE_FIXED) || 0;
  const priorityFee = Number(process.env.PUMPAPI_PRIORITY_FEE) || 0.00002;
  const partnerAddress =
    process.env.PUMPAPI_PARTNER_ADDRESS?.trim() || MULOCOIN.creatorWallet;

  cached = {
    configured: Boolean(partnerAddress),
    provider: "pumpfun",
    programId: PUMP_FUN_PROGRAM_ID_STRING,
    partnerAddress,
    partnerFeeRatio: ratio,
    partnerFeeFixed: feeFixed,
    priorityFee,
    feesEnabled: ratio > 0 || feeFixed > 0,
  };
  return cached;
}