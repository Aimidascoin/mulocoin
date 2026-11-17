import { NextResponse } from "next/server";
import { fetchPublicMarketData } from "@/services/market/server-market";
import { cdnCacheHeaders } from "@/lib/http-cache";

export const runtime = "nodejs";

export async function GET() {
  const data = await fetchPublicMarketData();
  // The live auditor and 3-second chart refresh need sub-30s granularity; a
  // short CDN cache still coalesces bursts without serving stale data.
  return NextResponse.json({ success: true, data }, { headers: cdnCacheHeaders(3, { maxAge: 0, stale: 3 }) });
}