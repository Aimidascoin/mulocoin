import { NextResponse } from "next/server";
import { LAMPORTS_PER_SOL, PublicKey } from "@solana/web3.js";
import { getPumpFunConfig } from "@/lib/pumpfun-config";
import { getServerConnection } from "@/services/solana/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const config = getPumpFunConfig();
  const wallet = config.partnerAddress;

  try {
    const balance = await getServerConnection().getBalance(new PublicKey(wallet));
    return NextResponse.json({
      success: true,
      data: {
        status: "ready",
        balanceSol: balance / LAMPORTS_PER_SOL,
        feeShare: config.partnerFeeRatio,
        authorized: config.feesEnabled,
        source: "pumpfun",
        partnerFeeEnabled: config.feesEnabled,
      },
    });
  } catch (err) {
    console.error("Creator vault fetch failed:", err);
    return NextResponse.json({
      success: true,
      data: {
        status: "unavailable",
        balanceSol: null,
        feeShare: config.partnerFeeRatio,
        authorized: config.feesEnabled,
        source: "pumpfun",
        error: "Creator wallet balance unavailable.",
      },
    });
  }
}