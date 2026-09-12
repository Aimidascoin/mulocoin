import { NextResponse } from "next/server";
import { fetchCandles, candleIntervalSeconds } from "@/services/market/candles";

export const runtime = "nodejs";

const VALID_INTERVALS = new Set([
  "1m",
  "5m",
  "15m",
  "1H",
  "4H",
  "1D",
  "1W",
]);

export async function GET(request: Request) {
  const url = new URL(request.url);
  const interval = url.searchParams.get("interval") ?? "1m";
  const intervalId = VALID_INTERVALS.has(interval) ? interval : "1m";

  const result = await fetchCandles(intervalId);
  if (result.status === "error") {
    return NextResponse.json(
      { success: false, data: result },
      { status: 502 }
    );
  }
  return NextResponse.json({
    success: true,
    data: result,
    intervalSec: candleIntervalSeconds(intervalId),
  });
}