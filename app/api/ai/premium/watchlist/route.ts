import { NextResponse } from "next/server";
import { PublicKey } from "@solana/web3.js";
import { getPremiumWallet } from "@/lib/premium/auth";
import { normalizeWatchlist } from "@/lib/premium/watchlist";
import { getWatchlist, setWatchlist } from "@/services/premium/watchlist";
import { syncWatcherIndex } from "@/services/premium/alert-delivery";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * SOLMINER Pro watchlist (per-wallet validator list for alerts).
 * Both methods require a valid entitlement token for the same wallet.
 */

function parseWallet(raw: string | null | unknown): string | null {
  if (typeof raw !== "string" || !raw) return null;
  try {
    return new PublicKey(raw).toBase58();
  } catch {
    return null;
  }
}

function premiumRequired() {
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

export async function GET(request: Request) {
  const address = parseWallet(new URL(request.url).searchParams.get("wallet"));
  if (!address) {
    return NextResponse.json(
      { success: false, error: "A valid wallet query param is required.", data: null },
      { status: 400 }
    );
  }
  if (getPremiumWallet(request) !== address) return premiumRequired();

  const watchlist = await getWatchlist(address).catch(() => null);
  if (watchlist === null) {
    return NextResponse.json(
      { success: false, error: "Watchlist storage is unavailable.", data: null },
      { status: 503 }
    );
  }
  return NextResponse.json({ success: true, data: { wallet: address, watchlist } });
}

export async function POST(request: Request) {
  const body = (await request.json().catch(() => null)) as {
    wallet?: unknown;
    votePubkeys?: unknown;
  } | null;
  const address = parseWallet(body?.wallet);
  if (!address) {
    return NextResponse.json(
      { success: false, error: "A valid wallet address is required.", data: null },
      { status: 400 }
    );
  }
  if (getPremiumWallet(request) !== address) return premiumRequired();

  const watchlist = normalizeWatchlist(body?.votePubkeys);
  const previous = (await getWatchlist(address).catch(() => null)) ?? [];
  const saved = await setWatchlist(address, watchlist).catch(() => null);
  if (saved === null) {
    return NextResponse.json(
      { success: false, error: "Watchlist storage is unavailable.", data: null },
      { status: 503 }
    );
  }
  // Keep the validator->watchers index aligned for alert dispatch.
  await syncWatcherIndex(address, previous, saved).catch(() => undefined);
  return NextResponse.json({ success: true, data: { wallet: address, watchlist: saved } });
}
