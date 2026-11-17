import { NextResponse } from "next/server";
import { intelligenceStore } from "@/services/validator-intelligence/history-store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const votePubkey = url.searchParams.get("votePubkey");
  const daysParam = Number(url.searchParams.get("days"));
  const days = Number.isFinite(daysParam) && daysParam > 0 ? Math.min(daysParam, 365) : 30;

  try {
    if (votePubkey) {
      const history = await intelligenceStore.getHistory(votePubkey, days);
      return NextResponse.json({
        success: true,
        data: { votePubkey, days, history },
      });
    }
    const all = await intelligenceStore.getAllHistory(days);
    return NextResponse.json({ success: true, data: { days, history: all } });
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
