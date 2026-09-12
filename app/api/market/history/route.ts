import { NextResponse } from "next/server";
import { getTradingProvider } from "@/lib/trading/provider";

export const runtime = "nodejs";

export async function GET() {
  const provider = getTradingProvider();
  const health = await provider.getHealth();

  if (health.status !== "ok") {
    return NextResponse.json({
      success: true,
      data: {
        status: "unavailable",
        candles: [],
        interval: null,
        message: "Historical chart data is not yet available.",
      },
    });
  }

  return NextResponse.json({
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
  });
}