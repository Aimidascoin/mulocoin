import { NextResponse } from "next/server";
import {
  buildProviderVerification,
  tradingEnabled,
} from "@/lib/trading/provider";
import type { ProviderVerification } from "@/lib/trading/types";
import { TRADING_ENABLED_REQUIRED_CHECKS } from "@/lib/trading/config";
import { MULOCOIN } from "@/lib/mulocoin";

export const runtime = "nodejs";

export async function GET() {
  const verification = await buildProviderVerification();
  const enabled = tradingEnabled(verification);

  const checks = [
    { name: TRADING_ENABLED_REQUIRED_CHECKS[0], ok: verification.rpcConnected },
    { name: TRADING_ENABLED_REQUIRED_CHECKS[1], ok: verification.rpcNetworkVerified },
    { name: TRADING_ENABLED_REQUIRED_CHECKS[2], ok: verification.providerReachable },
    { name: TRADING_ENABLED_REQUIRED_CHECKS[3], ok: verification.networkMatch },
    { name: TRADING_ENABLED_REQUIRED_CHECKS[4], ok: verification.programVerified },
    { name: TRADING_ENABLED_REQUIRED_CHECKS[5], ok: verification.marketExists },
    { name: TRADING_ENABLED_REQUIRED_CHECKS[6], ok: verification.marketActive },
  ];

  return NextResponse.json({
    success: true,
    data: {
      status: enabled ? "ok" : "degraded",
      tradingEnabled: enabled,
      mint: MULOCOIN.mint,
      checks,
      verification: withoutError(verification),
      reason: enabled
        ? null
        : "Trading temporarily unavailable: mainnet verification failed.",
    },
  });
}

function withoutError(v: ProviderVerification): Record<string, unknown> {
  const { ...rest } = v;
  return rest;
}