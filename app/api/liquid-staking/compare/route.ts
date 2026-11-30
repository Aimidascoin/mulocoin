import { NextResponse } from "next/server";
import { getLiquidStakingAdapter } from "@/services/liquid-staking";
import {
  LIQUID_PROVIDER_DESCRIPTORS,
  scoreLiquidProviders,
  type ProviderScoreInput,
} from "@/lib/liquid-staking/provider-score";
import type { LiquidStakingProviderId } from "@/lib/liquid-staking/types";
import { cdnCacheHeaders } from "@/lib/http-cache";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const PROVIDERS: LiquidStakingProviderId[] = ["marinade", "jito"];

export async function GET(request: Request) {
  const url = new URL(request.url);
  const network = (url.searchParams.get("network") === "devnet" ? "devnet" : "mainnet-beta") as
    | "mainnet-beta"
    | "devnet";
  const amountSol = Number(url.searchParams.get("amountSol")) || 0;

  const settled = await Promise.all(
    PROVIDERS.map(async (id) => {
      try {
        const adapter = getLiquidStakingAdapter(id);
        const [info, rate] = await Promise.all([
          adapter.getInfo(network),
          adapter.getExchangeRate(network),
        ]);
        return { id, info, rate, ok: true as const };
      } catch (err) {
        return {
          id,
          ok: false as const,
          error: err instanceof Error ? err.message : "Provider unavailable.",
        };
      }
    })
  );

  const inputs: ProviderScoreInput[] = [];
  const unavailable: Array<{ id: LiquidStakingProviderId; error: string }> = [];

  for (const entry of settled) {
    if (!entry.ok) {
      unavailable.push({ id: entry.id, error: entry.error });
      continue;
    }
    inputs.push({
      id: entry.id,
      name: entry.info.name,
      tokenSymbol: entry.info.tokenSymbol,
      rewardFeePct: entry.info.rewardFeePct,
      withdrawalFeePct: entry.info.withdrawalFeePct,
      instantUnstakeFeeRangePct: entry.info.instantUnstakeFeeRangePct,
      liquidity: LIQUID_PROVIDER_DESCRIPTORS[entry.id].liquidity,
      rateSolPerToken: entry.rate.solPerMSol,
      status: entry.info.status,
    });
  }

  const comparison = scoreLiquidProviders(inputs, { amountSol });

  // Attach the live rate's timestamp so the UI can show freshness without a
  // second round-trip.
  const lastUpdated = settled.reduce((latest, entry) => {
    if (!entry.ok) return latest;
    return Math.max(latest, entry.rate.lastUpdated);
  }, 0);

  return NextResponse.json(
    {
      success: true,
      error: null,
      data: {
        network,
        amountSol,
        recommended: comparison.recommended,
        providers: comparison.providers,
        margin: comparison.margin,
        headline: comparison.headline,
        unavailable,
        lastUpdated,
        dataSource: "on-chain stake pool account (totalLamports / poolTokenSupply)",
      },
    },
    { headers: cdnCacheHeaders(30, { maxAge: 0 }) }
  );
}
