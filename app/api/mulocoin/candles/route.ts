import { NextResponse } from "next/server";
import { fetchCandles, candleIntervalSeconds } from "@/services/market/candles";
import { fetchGmgnCandles, gmgnSupport } from "@/services/gmgn/kline";
import { cdnCacheHeaders } from "@/lib/http-cache";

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
  const intervalSec = candleIntervalSeconds(intervalId);
  // 3-second chart refresh: keep the CDN cache shorter than the poll so a
  // fresh candle is actually visible on each tick.
  const headers = cdnCacheHeaders(3, { maxAge: 0, stale: 3 });

  // On-chain wins. GMGN is a fallback for history the curve's signature list
  // no longer covers, not an override: it carries no buy/sell counts, and it
  // converts to SOL with a live CoinGecko spot price, so preferring it made the
  // same token price differently depending on which interval tab was open.
  const result = await fetchCandles(intervalId);
  if (result.status === "error") {
    return NextResponse.json(
      { success: false, data: result },
      { status: 502 }
    );
  }

  if (result.candles.length === 0 && gmgnSupport(intervalId)) {
    const candles = await fetchGmgnCandles(intervalId);
    if (candles && candles.length > 0) {
      return NextResponse.json(
        {
          success: true,
          data: {
            status: "ready",
            intervalSec,
            candles,
            source: "gmgn",
          },
          intervalSec,
        },
        { headers }
      );
    }
  }

  return NextResponse.json(
    {
      success: true,
      data: { ...result, source: "onchain" },
      intervalSec,
    },
    { headers }
  );
}