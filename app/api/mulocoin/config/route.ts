import { NextResponse } from "next/server";
import {
  buildProviderVerification,
  tradingEnabled,
} from "@/lib/trading/provider";
import {
  TRADING_ENABLED_REQUIRED_CHECKS,
  QUOTE_TTL_MS,
} from "@/lib/trading/config";
import { PUMPAPI_BASE_URL } from "@/lib/trading/pumpfun/gateway";
import { getPumpFunConfig } from "@/lib/pumpfun-config";
import { MULOCOIN } from "@/lib/mulocoin";
import { DEMO_MODE, TARGET_NETWORK } from "@/lib/constants";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const config = getPumpFunConfig();
  const verification = await buildProviderVerification();
  const enabled = tradingEnabled(verification);
  const market = verification.market;

  const checks = [
    {
      name: TRADING_ENABLED_REQUIRED_CHECKS[0],
      ok: verification.rpcConnected,
      fact: verification.rpcConnected
        ? "Solana RPC responding"
        : "Solana RPC unreachable",
    },
    {
      name: TRADING_ENABLED_REQUIRED_CHECKS[1],
      ok: verification.rpcNetworkVerified,
      fact: verification.rpcNetworkVerified
        ? `RPC confirms ${TARGET_NETWORK}`
        : `RPC did not verify ${TARGET_NETWORK}`,
    },
    {
      name: TRADING_ENABLED_REQUIRED_CHECKS[2],
      ok: verification.providerReachable,
      fact: verification.providerReachable
        ? "pump.fun bonding curve found on mainnet"
        : "pump.fun bonding curve not found",
    },
    {
      name: TRADING_ENABLED_REQUIRED_CHECKS[3],
      ok: verification.networkMatch,
      fact: verification.providerNetwork
        ? `provider on "${verification.providerNetwork}" (target ${TARGET_NETWORK})`
        : "provider reported no network",
    },
    {
      name: TRADING_ENABLED_REQUIRED_CHECKS[4],
      ok: verification.programVerified,
      fact: verification.providerProgramId
        ? `bonding curve owned by ${shorten(verification.providerProgramId)}`
        : "no program verified",
    },
    {
      name: TRADING_ENABLED_REQUIRED_CHECKS[5],
      ok: verification.marketExists,
      fact: market
        ? `MULO market on curve ${shorten(market.bondingCurveAddress ?? market.marketId)}`
        : "no MULO market found",
    },
    {
      name: TRADING_ENABLED_REQUIRED_CHECKS[6],
      ok: verification.marketActive,
      fact: market
        ? `reserves ${market.virtualSolReserves.toFixed(4)} SOL virtual / ${market.virtualTokenReserves.toFixed(2)} MULO${
            market.graduated ? " — graduated" : ""
          }`
        : "no market to check",
    },
    {
      name: config.feesEnabled
        ? "MuloCoin fee configured"
        : "MuloCoin fee configured (0 — partner fee turned off)",
      ok: true,
      fact: config.feesEnabled
        ? `${(config.partnerFeeRatio * 100).toFixed(2)}% per trade → ${shorten(config.partnerAddress)}`
        : "no service fee charged; pump.fun platform fees still apply",
    },
  ];

  return NextResponse.json({
    success: true,
    data: {
      checkedAt: new Date().toISOString(),
      mint: MULOCOIN.mint,
      demoMode: DEMO_MODE,
      summary: {
        status: !DEMO_MODE && enabled ? "synchronized" : "degraded",
        tradingEnabled: enabled,
        synchronizationMatch: enabled && config.configured,
        reason: !enabled
          ? "Trading temporarily unavailable: mainnet verification failed."
          : null,
      },
      settings: {
        targetNetwork: TARGET_NETWORK,
        targetProgramId: config.programId || null,
        partnerAddress: config.partnerAddress,
        partnerFeeRatio: config.partnerFeeRatio,
        feesEnabled: config.feesEnabled,
        configComplete: config.configured,
        apiBaseUrl: PUMPAPI_BASE_URL,
        quoteTtlMs: QUOTE_TTL_MS,
      },
      provider: {
        reachable: verification.providerReachable,
        network: verification.providerNetwork,
        programId: verification.providerProgramId,
        version: verification.providerVersion,
      },
      market: market
        ? {
            exists: true,
            active: verification.marketActive,
            mint: market.baseMint,
            bondingCurve: market.bondingCurveAddress,
            creator: market.creator,
            priceSol: market.priceSOL,
            priceUsd: market.price,
            virtualSolReserves: market.virtualSolReserves,
            virtualTokenReserves: market.virtualTokenReserves,
            realSolReserves: market.realSolReserves,
            realTokenReserves: market.realTokenReserves,
            progress: market.progress,
            graduated: market.graduated,
            created: market.createdAt,
          }
        : { exists: false },
      sync: {
        curveAddressMatches: verification.marketExists,
        programIdMatches:
          verification.providerProgramId !== null &&
          verification.providerProgramId === config.programId,
      },
      checks,
    },
  });
}

function shorten(value: string): string {
  if (value.length <= 12) return value;
  return `${value.slice(0, 6)}…${value.slice(-4)}`;
}