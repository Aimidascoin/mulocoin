import { NextResponse } from "next/server";
import {
  buildProviderVerification,
  tradingEnabled,
} from "@/lib/trading/provider";
import type { ProviderVerification } from "@/lib/trading/types";
import { TRADING_ENABLED_REQUIRED_CHECKS } from "@/lib/trading/config";
import { MULOCOIN } from "@/lib/mulocoin";
import { alertsConfigured, sendOpsAlert } from "@/lib/ops/alerts";
import { log } from "@/lib/ops/logger";
import { redisConfigured } from "@/lib/redis-rest";
import { intelligenceStore } from "@/services/validator-intelligence/history-store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Alert on transitions only, not on every uptime probe. */
let lastHealthy: boolean | null = null;

export async function GET() {
  const verification = await buildProviderVerification();
  const enabled = tradingEnabled(verification);
  const store = await intelligenceStore.getStatus().catch(() => null);
  const healthy = enabled && store !== null;
  const reason = healthy
    ? null
    : !enabled
      ? "Trading temporarily unavailable: mainnet verification failed."
      : "Intelligence store could not be read.";

  const checks = [
    { name: TRADING_ENABLED_REQUIRED_CHECKS[0], ok: verification.rpcConnected },
    { name: TRADING_ENABLED_REQUIRED_CHECKS[1], ok: verification.rpcNetworkVerified },
    { name: TRADING_ENABLED_REQUIRED_CHECKS[2], ok: verification.providerReachable },
    { name: TRADING_ENABLED_REQUIRED_CHECKS[3], ok: verification.networkMatch },
    { name: TRADING_ENABLED_REQUIRED_CHECKS[4], ok: verification.programVerified },
    { name: TRADING_ENABLED_REQUIRED_CHECKS[5], ok: verification.marketExists },
    { name: TRADING_ENABLED_REQUIRED_CHECKS[6], ok: verification.marketActive },
    { name: "intelligence-store", ok: store !== null },
  ];

  if (lastHealthy !== healthy) {
    lastHealthy = healthy;
    const level = healthy ? "info" : "warn";
    log(level, "health", healthy ? "Service recovered" : "Service degraded", {
      reason,
      tradingEnabled: enabled,
      store: store?.storePath ?? "unavailable",
    });
    if (!healthy) {
      void sendOpsAlert({
        severity: "warning",
        title: "MuloCoin health check degraded",
        detail: reason ?? undefined,
        dedupeKey: "health:degraded",
      });
    }
  }

  return NextResponse.json({
    success: true,
    data: {
      status: healthy ? "ok" : "degraded",
      tradingEnabled: enabled,
      mint: MULOCOIN.mint,
      checks,
      verification: withoutError(verification),
      reason,
      observability: {
        checkedAt: new Date().toISOString(),
        uptimeSeconds: Math.round(process.uptime()),
        logFormat: "json",
        alertsConfigured: alertsConfigured(),
        durableStore: redisConfigured(),
        intelligenceBackend: store?.storePath ?? "unavailable",
      },
    },
  });
}

function withoutError(v: ProviderVerification): Record<string, unknown> {
  const { ...rest } = v;
  return rest;
}
