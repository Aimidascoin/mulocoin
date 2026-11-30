import { NextResponse } from "next/server";
import { LAMPORTS_PER_SOL, PublicKey } from "@solana/web3.js";
import { getPumpFunConfig } from "@/lib/pumpfun-config";
import { getServerConnection } from "@/services/solana/server";
import { cdnCacheHeaders } from "@/lib/http-cache";

export const runtime = "nodejs";

export async function GET() {
  const config = getPumpFunConfig();
  const wallet = config.partnerAddress;

  try {
    const balance = await getServerConnection().getBalance(new PublicKey(wallet));
    return NextResponse.json(
      {
        success: true,
        data: {
          status: "ready",
          balanceSol: balance / LAMPORTS_PER_SOL,
          feeShare: config.partnerFeeRatio,
          authorized: config.feesEnabled,
          source: "pumpfun",
          partnerFeeEnabled: config.feesEnabled,
        },
      },
      { headers: cdnCacheHeaders(45, { maxAge: 0 }) }
    );
  } catch (err) {
    console.error("Creator vault fetch failed:", err);
    return NextResponse.json(
      {
        success: true,
        data: {
          status: "unavailable",
          balanceSol: null,
          feeShare: config.partnerFeeRatio,
          authorized: config.feesEnabled,
          source: "pumpfun",
          error: "Creator wallet balance unavailable.",
        },
      },
      { headers: cdnCacheHeaders(45, { maxAge: 0 }) }
    );
  }
}