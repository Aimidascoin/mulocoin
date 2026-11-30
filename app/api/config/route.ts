import { NextResponse } from "next/server";
import {
  MULOCOIN,
} from "@/lib/mulocoin";
import {
  CREATOR_WALLET,
  MULO_MINT,
  NETWORK_DISPLAY,
  TARGET_NETWORK,
} from "@/lib/constants";
import { getPumpFunConfig } from "@/lib/pumpfun-config";
import { cdnCacheHeaders } from "@/lib/http-cache";

export const runtime = "nodejs";

export async function GET() {
  return NextResponse.json(
    {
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
        demoMode: false,
        providerConfigured: getPumpFunConfig().configured,
        partnerAddress: getPumpFunConfig().partnerAddress,
        partnerFeeRatio: getPumpFunConfig().partnerFeeRatio,
        feesEnabled: getPumpFunConfig().feesEnabled,
      },
    },
    // Static build-time config — safe to serve from the CDN for a while.
    { headers: cdnCacheHeaders(300, { maxAge: 60 }) }
  );
}
