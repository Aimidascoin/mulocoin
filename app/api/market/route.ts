import { NextResponse } from "next/server";
import { fetchPublicMarketData } from "@/services/market/server-market";
import { cdnCacheHeaders } from "@/lib/http-cache";

export const runtime = "nodejs";

export async function GET() {
  const data = await fetchPublicMarketData();
  return NextResponse.json({ success: true, data }, { headers: cdnCacheHeaders(30) });
}