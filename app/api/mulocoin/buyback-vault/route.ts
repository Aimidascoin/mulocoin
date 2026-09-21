import { NextResponse } from "next/server";
import { MULOCOIN } from "@/lib/mulocoin";
import { cdnCacheHeaders } from "@/lib/http-cache";

export const runtime = "nodejs";

export async function GET() {
  return NextResponse.json(
    {
      success: true,
      data: {
        status: "unavailable",
        balanceSol: null,
        thresholdSol: MULOCOIN.buybackThresholdSol,
        vaultStatus: "unavailable",
        source: "pumpfun",
        error:
          "No buyback vault in the pump.fun model — creator earnings accumulate in the partner wallet.",
      },
    },
    { headers: cdnCacheHeaders(60, { maxAge: 0 }) }
  );
}