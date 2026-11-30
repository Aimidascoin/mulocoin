import { NextResponse } from "next/server";
import { PublicKey } from "@solana/web3.js";
import { fetchLiquidDeposits } from "@/services/liquid-staking/deposit-history";
import { cdnCacheHeaders } from "@/lib/http-cache";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Verified, on-chain liquid-staking deposits for a wallet. Read-only: this
 * never signs or submits a transaction and never trusts a client-supplied
 * amount. Amounts are reconstructed from the wallet's own signed deposits.
 */
export async function GET(request: Request) {
  const url = new URL(request.url);
  const wallet = url.searchParams.get("wallet");
  const network = url.searchParams.get("network") === "devnet" ? "devnet" : "mainnet-beta";
  const force = url.searchParams.get("refresh") === "1";

  if (!wallet) {
    return NextResponse.json(
      { success: false, error: "A wallet query param is required.", data: null },
      { status: 400 }
    );
  }
  try {
    new PublicKey(wallet);
  } catch {
    return NextResponse.json(
      { success: false, error: "A valid wallet query param is required.", data: null },
      { status: 400 }
    );
  }

  try {
    const deposits = await fetchLiquidDeposits({ wallet, network, force });
    // An explicit refresh is a user-triggered bypass: never let an edge or
    // browser cache answer it. Ordinary reads can be edge-cached briefly.
    const headers = force
      ? { "Cache-Control": "no-store, max-age=0, must-revalidate" }
      : cdnCacheHeaders(60, { maxAge: 0 });
    return NextResponse.json(
      { success: true, error: null, data: { deposits } },
      { headers }
    );
  } catch (err) {
    return NextResponse.json(
      {
        success: false,
        error: err instanceof Error ? err.message : "Deposit history unavailable.",
        data: null,
      },
      { status: 503 }
    );
  }
}
