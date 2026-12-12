import { NextResponse } from "next/server";
import { PublicKey } from "@solana/web3.js";
import { verifyPremiumToken } from "@/lib/premium/auth";
import { getPremiumConfig } from "@/lib/premium/config";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * SOLMINER Pro session status: validates the caller's entitlement token
 * (Authorization: Bearer) against the wallet query param. Eligibility
 * itself is re-checked at issuance time (POST /verify); status is a cheap
 * signature+expiry check so the UI can resume a previous unlock.
 */
export async function GET(request: Request) {
  const url = new URL(request.url);
  const wallet = url.searchParams.get("wallet") ?? "";
  let address: string;
  try {
    address = new PublicKey(wallet).toBase58();
  } catch {
    return NextResponse.json(
      { success: false, error: "A valid wallet query param is required.", data: null },
      { status: 400 }
    );
  }

  const header = request.headers.get("authorization") ?? "";
  const token = header.startsWith("Bearer ") ? header.slice(7).trim() : "";
  const verified = token ? verifyPremiumToken(token) : null;
  const entitled = verified !== null && verified.wallet === address;
  const config = getPremiumConfig();

  return NextResponse.json({
    success: true,
    data: {
      entitled,
      wallet: address,
      expiresAt: entitled ? verified.expiresAt : null,
      minStakeSol: config.minStakeSol,
      minMuloHold: config.minMuloHold,
    },
  });
}
