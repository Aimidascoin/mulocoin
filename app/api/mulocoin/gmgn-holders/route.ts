import { NextResponse } from "next/server";
import { fetchGmgnHolders } from "@/services/gmgn/holders";
import { cdnCacheHeaders } from "@/lib/http-cache";

export const runtime = "nodejs";

export const dynamic = "force-dynamic";

export async function GET() {
  const data = await fetchGmgnHolders();
  if (!data) {
    return NextResponse.json({ success: false, data: null }, { status: 502 });
  }
  return NextResponse.json(
    { success: true, data },
    { headers: cdnCacheHeaders(120, { maxAge: 0 }) }
  );
}