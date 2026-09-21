import { NextResponse } from "next/server";
import { fetchRecentTrades } from "@/services/trades/feed";
import { cdnCacheHeaders } from "@/lib/http-cache";

export const runtime = "nodejs";

export async function GET() {
  const result = await fetchRecentTrades();
  return NextResponse.json(
    { success: true, data: result },
    { headers: cdnCacheHeaders(15, { maxAge: 0 }) }
  );
}