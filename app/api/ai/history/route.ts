import { NextResponse } from "next/server";
import { intelligenceStore } from "@/services/validator-intelligence/history-store";
import { getPremiumWallet } from "@/lib/premium/auth";
import { FREE_HISTORY_DAYS } from "@/lib/premium/config";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const votePubkey = url.searchParams.get("votePubkey");
  const daysParam = Number(url.searchParams.get("days"));
  const days = Number.isFinite(daysParam) && daysParam > 0 ? Math.min(daysParam, 365) : 30;

  // SOLMINER Pro gate: non-entitled callers get a short teaser window.
  const premium = getPremiumWallet(request) !== null;
  const servedDays = premium ? days : Math.min(days, FREE_HISTORY_DAYS);

  try {
    if (votePubkey) {
      const history = await intelligenceStore.getHistory(votePubkey, servedDays);
      return NextResponse.json({
        success: true,
        data: {
          votePubkey,
          days: servedDays,
          requestedDays: days,
          premiumRequired: !premium,
          history,
        },
      });
    }
    if (!premium) {
      return NextResponse.json(
        {
          success: false,
          error:
            "Full history export requires SOLMINER Pro. Per-validator history is available on the free tier (7 days).",
          premiumRequired: true,
          data: null,
        },
        { status: 403 }
      );
    }
    const all = await intelligenceStore.getAllHistory(servedDays);
    return NextResponse.json({
      success: true,
      data: { days: servedDays, requestedDays: days, premiumRequired: !premium, history: all },
    });
  } catch (err) {
    return NextResponse.json(
      {
        success: false,
        data: null,
        error: err instanceof Error ? err.message : "Could not read history.",
      },
      { status: 503 }
    );
  }
}
