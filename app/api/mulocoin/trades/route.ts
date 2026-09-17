import { NextResponse } from "next/server";
import { fetchRecentTrades } from "@/services/trades/feed";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const result = await fetchRecentTrades();
  return NextResponse.json({ success: true, data: result });
}