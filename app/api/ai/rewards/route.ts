import { NextResponse } from "next/server";
import { estimateRewards } from "@/lib/intelligence/rewards";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function num(value: string | null, fallback: number | null): number | null {
  if (value === null) return fallback;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

export async function GET(request: Request) {
  const url = new URL(request.url);
  const amountSol = num(url.searchParams.get("amountSol"), 0) ?? 0;
  const grossApyPct = num(url.searchParams.get("grossApyPct"), 7) ?? 7;
  const commissionPct = num(url.searchParams.get("commissionPct"), 0) ?? 0;
  const solPriceUsd = num(url.searchParams.get("solPriceUsd"), null);

  if (amountSol < 0 || amountSol > 1_000_000) {
    return NextResponse.json(
      { success: false, data: null, error: "amountSol out of range." },
      { status: 400 }
    );
  }

  const data = estimateRewards({
    amountSol,
    grossApyPct,
    commissionPct,
    solPriceUsd,
  });
  return NextResponse.json({ success: true, data });
}
