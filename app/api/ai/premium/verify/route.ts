import { NextResponse } from "next/server";
import { PublicKey } from "@solana/web3.js";
import { issuePremiumToken, verifyPremiumChallenge } from "@/lib/premium/auth";
import { checkPremiumEligibility } from "@/services/premium/eligibility";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * SOLMINER Pro unlock step 2: verify the wallet signature over the
 * challenge, re-check on-chain eligibility (stake-or-hold), and mint a
 * 24h entitlement token when eligible. Ineligible wallets get their
 * current legs back so the UI can show exactly what is missing.
 */
export async function POST(request: Request) {
  const body = (await request.json().catch(() => null)) as {
    wallet?: unknown;
    challenge?: unknown;
    signature?: unknown;
  } | null;
  const wallet = typeof body?.wallet === "string" ? body.wallet : "";
  const challenge = typeof body?.challenge === "string" ? body.challenge : "";
  const signature = typeof body?.signature === "string" ? body.signature : "";

  let address: string;
  try {
    address = new PublicKey(wallet).toBase58();
  } catch {
    return NextResponse.json(
      { success: false, error: "A valid wallet address is required.", data: null },
      { status: 400 }
    );
  }
  if (!challenge || !signature) {
    return NextResponse.json(
      { success: false, error: "challenge and signature are required.", data: null },
      { status: 400 }
    );
  }

  const verified = verifyPremiumChallenge({ address, nonce: challenge, signature });
  if (!verified.ok) {
    return NextResponse.json(
      { success: false, error: verified.reason ?? "Signature verification failed.", data: null },
      { status: 401 }
    );
  }

  try {
    const eligibility = await checkPremiumEligibility(address);
    if (!eligibility.entitled) {
      return NextResponse.json({
        success: true,
        data: { entitled: false, token: null, expiresAt: null, eligibility },
      });
    }
    const { token, expiresAt } = issuePremiumToken(address);
    return NextResponse.json({
      success: true,
      data: { entitled: true, token, expiresAt, eligibility },
    });
  } catch (err) {
    return NextResponse.json(
      {
        success: false,
        error:
          err instanceof Error ? err.message : "Eligibility check failed.",
        data: null,
      },
      { status: 503 }
    );
  }
}
