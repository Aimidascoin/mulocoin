import { NextResponse } from "next/server";
import { buildTrustPack } from "@/services/trust/pack";
import { cdnCacheHeaders } from "@/lib/http-cache";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const pack = await buildTrustPack();
  return NextResponse.json(
    { success: true, data: pack },
    { headers: cdnCacheHeaders(90, { maxAge: 0 }) }
  );
}