import { NextResponse } from "next/server";
import { fetchGmgnIntel } from "@/services/gmgn/intel";

export const runtime = "nodejs";

export const dynamic = "force-dynamic";

export async function GET() {
  const data = await fetchGmgnIntel();
  if (!data) {
    return NextResponse.json({ success: false, data: null }, { status: 502 });
  }
  return NextResponse.json({ success: true, data });
}