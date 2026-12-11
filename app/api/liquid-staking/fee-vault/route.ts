import { NextResponse } from "next/server";
import { LAMPORTS_PER_SOL, PublicKey } from "@solana/web3.js";
import { getServerConnection } from "@/services/solana/server";
import { getLiquidStakingRevenueConfig } from "@/lib/liquid-staking/revenue-config";
import { MULOCOIN } from "@/lib/mulocoin";
import { cdnCacheHeaders } from "@/lib/http-cache";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Real SOL balance of the wallet that receives the MULO buyback share of
 * staking fees. Read-only: this route never moves funds or signs transactions.
 * Buybacks themselves are executed manually by the team when the threshold is
 * reached — nothing is traded automatically by the backend.
 */
export async function GET() {
  const config = getLiquidStakingRevenueConfig();
  try {
    const wallet = new PublicKey(config.buybackAddress);
    const lamports = await getServerConnection().getBalance(wallet, "confirmed");
    const balanceSol = lamports / LAMPORTS_PER_SOL;
    const thresholdSol = MULOCOIN.buybackThresholdSol;
    return NextResponse.json({
      success: true,
      error: null,
      data: {
        address: wallet.toBase58(),
        balanceSol,
        thresholdSol,
        // Rounded: raw float multiplication (0.1 * 0.2) otherwise surfaces
        // in the UI as 0.020000000000000004% of each deposit.
        buybackFeePct: config.enabled
          ? Number((config.feePct * config.buybackShare).toFixed(4))
          : 0,
        status: balanceSol >= thresholdSol ? "threshold_reached" : "accumulating",
        lastUpdated: Date.now(),
      },
    }, { headers: cdnCacheHeaders(45, { maxAge: 0 }) });
  } catch (err) {
    return NextResponse.json(
      {
        success: false,
        error: err instanceof Error ? err.message : "Buyback wallet unreadable.",
        data: null,
      },
      { status: 503 }
    );
  }
}
