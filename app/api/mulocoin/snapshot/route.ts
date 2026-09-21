import { NextResponse } from "next/server";
import { fetchVerifiedSnapshot } from "@/services/site/verified";
import { cdnCacheHeaders } from "@/lib/http-cache";

export const runtime = "nodejs";

export async function GET() {
  const snapshot = await fetchVerifiedSnapshot();
  return NextResponse.json(
    { success: true, data: snapshot },
    { headers: cdnCacheHeaders(45, { maxAge: 0 }) }
  );
}