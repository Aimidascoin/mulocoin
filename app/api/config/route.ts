import { NextResponse } from "next/server";
import {
  MULOCOIN,
} from "@/lib/mulocoin";
import {
  CREATOR_WALLET,
  DEMO_MODE,
  MULO_MINT,
  NETWORK_DISPLAY,
  TARGET_NETWORK,
} from "@/lib/constants";
import { getPumpFunConfig } from "@/lib/pumpfun-config";

export const runtime = "nodejs";

export async function GET() {
  return NextResponse.json({
    success: true,
    data: {
      network: { display: NETWORK_DISPLAY, target: TARGET_NETWORK },
      mint: MULO_MINT,
      symbol: MULOCOIN.symbol,
      name: MULOCOIN.name,
      decimals: MULOCOIN.decimals,
      totalSupply: MULOCOIN.totalSupply,
      graduationTargetSol: MULOCOIN.graduationTargetSol,
      creatorWallet: CREATOR_WALLET,
      metrics: {
        tradingFeePct: MULOCOIN.tradingFeePct,
        creatorFeeShare: MULOCOIN.creatorFeeShare,
        treasuryFeeShare: MULOCOIN.treasuryFeeShare,
        buybackFeeShare: MULOCOIN.buybackFeeShare,
        buybackThresholdSol: MULOCOIN.buybackThresholdSol,
        defaultSlippage: MULOCOIN.defaultSlippage,
      },
      demoMode: DEMO_MODE,
      providerConfigured: getPumpFunConfig().configured,
      partnerAddress: getPumpFunConfig().partnerAddress,
      partnerFeeRatio: getPumpFunConfig().partnerFeeRatio,
      feesEnabled: getPumpFunConfig().feesEnabled,
    },
  });
}