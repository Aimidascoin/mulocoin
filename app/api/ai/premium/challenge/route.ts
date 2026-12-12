import { NextResponse } from "next/server";
import { PublicKey } from "@solana/web3.js";
import { generatePremiumNonce } from "@/lib/premium/auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * SOLMINER Pro unlock step 1: issue a sign-to-prove challenge for a wallet.
 * The client signs `message` with its wallet; POST /api/ai/premium/verify
 * checks the signature and on-chain eligibility.
 */
export async function POST(request: Request) {
  const body = (await request.json().catch(() => null)) as {
    wallet?: unknown;
  } | null;
  const wallet = typeof body?.wallet === "string" ? body.wallet : "";
  let address: string;
  try {
    address = new PublicKey(wallet).toBase58();
  } catch {
    return NextResponse.json(
      { success: false, error: "A valid wallet address is required.", data: null },
      { status: 400 }
    );
  }
  const { nonce, message, expiresAt } = generatePremiumNonce(address);
  return NextResponse.json({
    success: true,
    data: { challenge: nonce, message, expiresAt },
  });
}
