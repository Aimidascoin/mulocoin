import { NextResponse } from "next/server";
import { getLiquidStakingAdapter } from "@/services/liquid-staking";
import { cdnCacheHeaders } from "@/lib/http-cache";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const network = (url.searchParams.get("network") === "devnet" ? "devnet" : "mainnet-beta") as
    | "mainnet-beta"
    | "devnet";
  const providerId = (url.searchParams.get("provider") === "jito" ? "jito" : "marinade") as
    | "marinade"
    | "jito";
  try {
    const adapter = getLiquidStakingAdapter(providerId);
    const info = await adapter.getInfo(network);
    const rate = await adapter.getExchangeRate(network);
    const minDeposit = await adapter.getMinimumDepositSol(network);
    return NextResponse.json({
      success: true,
      error: null,
      data: {
        provider: info,
        exchangeRate: rate,
        minDepositSol: minDeposit,
      },
    }, { headers: cdnCacheHeaders(30, { maxAge: 0 }) });
  } catch (err) {
    return NextResponse.json(
      { success: false, error: err instanceof Error ? err.message : "Provider unavailable.", data: null },
      { status: 503 }
    );
  }
}
