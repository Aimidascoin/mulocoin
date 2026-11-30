import { NextResponse } from "next/server";
import { getTradingProvider } from "@/lib/trading/provider";
import { cdnCacheHeaders } from "@/lib/http-cache";

export const runtime = "nodejs";

export async function GET() {
  const provider = getTradingProvider();
  const health = await provider.getHealth();
  // Read-only health probe for the history chart; short CDN window.
  const headers = cdnCacheHeaders(15, { maxAge: 0, stale: 15 });

  if (health.status !== "ok") {
    return NextResponse.json(
      {
        success: true,
        data: {
          status: "unavailable",
          candles: [],
          interval: null,
          message: "Historical chart data is not yet available.",
        },
      },
      { headers }
    );
  }

  return NextResponse.json(
    {
      success: true,
      data: {
        status:
          health.network && health.network.toLowerCase() === "mainnet"
            ? "ready"
            : "unavailable",
        candles: [],
        interval: null,
        message: "Historical chart data is not yet available.",
      },
    },
    { headers }
  );
}