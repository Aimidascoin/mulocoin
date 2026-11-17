import { NextResponse } from "next/server";
import { recommendStaking } from "@/lib/liquid-staking/recommendation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ success: false, error: "Invalid JSON body.", data: null }, { status: 400 });
  }
  const b = (body ?? {}) as Record<string, unknown>;
  const amountSol = Number(b.amountSol);
  if (!Number.isFinite(amountSol) || amountSol <= 0) {
    return NextResponse.json({ success: false, error: "amountSol must be positive.", data: null }, { status: 400 });
  }
  const prefs = Array.isArray(b.preferences) ? (b.preferences as string[]) : [];
  const validPrefs = [
    "choose_validator", "small_amount", "liquidity", "simple",
    "direct_control", "compare_returns", "low_protocol_risk",
  ];
  const preferences = prefs.filter((p) => validPrefs.includes(p)) as never[];

  try {
    const result = recommendStaking({
      amountSol,
      solPriceUsd: Number(b.solPriceUsd) || 0,
      preferences,
      nativeMinSol: 1,
      nativeEstimatedApyPct: Number(b.nativeApyPct) || 7,
      liquidEstimatedApyPct: Number(b.liquidApyPct) || 7,
      liquidWithdrawalFeePct: 0.2,
      liquidInstantUnstakeFeePct: 0.3,
      hasExistingLiquidAta: Boolean(b.hasExistingLiquidAta),
    });
    return NextResponse.json({ success: true, error: null, data: result });
  } catch (err) {
    return NextResponse.json(
      { success: false, error: err instanceof Error ? err.message : "Recommendation failed.", data: null },
      { status: 500 }
    );
  }
}
