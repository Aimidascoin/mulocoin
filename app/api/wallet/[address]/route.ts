import { NextResponse } from "next/server";
import { PublicKey } from "@solana/web3.js";
import { fetchWalletSnapshot } from "@/services/solana/server-balances";
import { cdnCacheHeaders } from "@/lib/http-cache";

export const runtime = "nodejs";

export async function GET(
  _request: Request,
  context: { params: Promise<{ address: string }> }
) {
  const { address } = await context.params;
  if (!isValidPubkey(address)) {
    return NextResponse.json(
      { success: false, error: "Invalid wallet address." },
      { status: 400 }
    );
  }

  try {
    const snapshot = await fetchWalletSnapshot(address);
    // Public on-chain snapshot keyed by address; the client polls every 15s,
    // so a 10s CDN window still shows balances fresh within one poll cycle.
    return NextResponse.json(
      { success: true, data: snapshot },
      { headers: cdnCacheHeaders(20, { maxAge: 0 }) }
    );
  } catch (err) {
    console.error("Wallet snapshot failed:", err);
    return NextResponse.json(
      { success: false, error: "Wallet data temporarily unavailable." },
      { status: 502 }
    );
  }
}

function isValidPubkey(value: string): boolean {
  try {
    new PublicKey(value);
    return true;
  } catch {
    return false;
  }
}