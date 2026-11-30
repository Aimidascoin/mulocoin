import { NextResponse } from "next/server";
import { getPumpFunConfig } from "@/lib/pumpfun-config";
import { cdnCacheHeaders } from "@/lib/http-cache";

export const runtime = "nodejs";

export async function GET() {
  const config = getPumpFunConfig();
  // Static build-time config — safe to serve from the CDN.
  return NextResponse.json(
    { success: true, data: config },
    { headers: cdnCacheHeaders(300, { maxAge: 60 }) }
  );
}
