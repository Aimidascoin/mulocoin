import { NextResponse } from "next/server";
import { MULOCOIN } from "@/lib/mulocoin";
import { MULO_MINT } from "@/lib/constants";
import { readBondingCurve, buildPumpFunMarket } from "@/lib/trading/pumpfun/curve";
import { getServerConnection } from "@/services/solana/server";
import { PublicKey } from "@solana/web3.js";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const targetSol = MULOCOIN.graduationTargetSol;

  try {
    const curve = await readBondingCurve(
      getServerConnection(),
      new PublicKey(MULO_MINT)
    );
    if (!curve.state) {
      return NextResponse.json({
        success: true,
        data: {
          status: "unavailable",
          currentSol: null,
          targetSol,
          progressPct: null,
          source: "none",
          error: "Bonding curve account not found on mainnet.",
        },
      });
    }

    const market = buildPumpFunMarket(curve.state, MULO_MINT, curve.bondingCurve);

    return NextResponse.json({
      success: true,
      data: {
        status: "ready",
        currentSol: market.virtualSolReserves,
        targetSol,
        progressPct: Math.min(100, (market.virtualSolReserves / targetSol) * 100),
        source: "pumpfun",
        curveBalance:
          market.realSolReserves >= 0 ? market.realSolReserves : null,
      },
    });
  } catch (err) {
    console.error("Bonding curve fetch failed:", err);
    return NextResponse.json({
      success: true,
      data: {
        status: "unavailable",
        currentSol: null,
        targetSol,
        progressPct: null,
        source: "none",
        error: "Bonding curve data unavailable.",
      },
    });
  }
}