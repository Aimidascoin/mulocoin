import { NextResponse } from "next/server";
import { fetchMuvaMarketSummary } from "@/services/muva/market";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export async function GET() {
  const summary = await fetchMuvaMarketSummary();
  return NextResponse.json({ success: true, data: summary });
}