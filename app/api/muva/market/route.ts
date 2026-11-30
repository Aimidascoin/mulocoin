import { NextResponse } from "next/server";
import { fetchMuvaMarketSummary } from "@/services/muva/market";
import { cdnCacheHeaders } from "@/lib/http-cache";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export async function GET() {
  const summary = await fetchMuvaMarketSummary();
  // The client polls every 10s; a 5s CDN window coalesces bursts without
  // ever showing a poll older than one refresh cycle.
  return NextResponse.json(
    { success: true, data: summary },
    { headers: cdnCacheHeaders(20, { maxAge: 0 }) }
  );
}