import { NextResponse } from "next/server";
import { fetchPublicMarketData } from "@/services/market/server-market";

export const runtime = "nodejs";

export async function GET() {
  const data = await fetchPublicMarketData();
  return NextResponse.json({ success: true, data });
}