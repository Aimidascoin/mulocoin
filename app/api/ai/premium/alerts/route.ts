import { NextResponse } from "next/server";
import { PublicKey } from "@solana/web3.js";
import { getPremiumWallet } from "@/lib/premium/auth";
import { filterWatchlistAlerts } from "@/lib/premium/watchlist";
import { intelligenceStore } from "@/services/validator-intelligence/history-store";
import { getWatchlist } from "@/services/premium/watchlist";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * SOLMINER Pro watchlist alerts (in-app v1): monitoring alerts filtered to
 * the caller's watchlisted validators. Requires a valid entitlement token
 * for the same wallet; delivery beyond the panel (Discord/email) is future
 * work and would ride on this same filtered feed.
 */
export async function GET(request: Request) {
  const wallet = new URL(request.url).searchParams.get("wallet") ?? "";
  let address: string;
  try {
    address = new PublicKey(wallet).toBase58();
  } catch {
    return NextResponse.json(
      { success: false, error: "A valid wallet query param is required.", data: null },
      { status: 400 }
    );
  }
  if (getPremiumWallet(request) !== address) {
    return NextResponse.json(
      {
        success: false,
        error: "SOLMINER Pro entitlement required for this wallet.",
        premiumRequired: true,
        data: null,
      },
      { status: 403 }
    );
  }

  try {
    const watchlist = await getWatchlist(address);
    if (watchlist === null) {
      return NextResponse.json(
        { success: false, error: "Watchlist storage is unavailable.", data: null },
        { status: 503 }
      );
    }
    const recent = await intelligenceStore.getAlerts(200);
    const alerts = filterWatchlistAlerts(recent, watchlist).slice(0, 50);
    return NextResponse.json({
      success: true,
      data: { wallet: address, watchlist, alerts },
    });
  } catch (err) {
    return NextResponse.json(
      {
        success: false,
        error:
          err instanceof Error ? err.message : "Could not load watchlist alerts.",
        data: null,
      },
      { status: 503 }
    );
  }
}
