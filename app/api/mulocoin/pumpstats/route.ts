import { NextResponse } from "next/server";
import { fetchPumpfunStats } from "@/services/mulocoin/pumpstats";
import { cdnCacheHeaders } from "@/lib/http-cache";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const data = await fetchPumpfunStats();
  return NextResponse.json(
    { success: true, data },
    { headers: cdnCacheHeaders(60, { maxAge: 0 }) }
  );
}
