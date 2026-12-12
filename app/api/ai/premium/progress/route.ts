import { NextResponse } from "next/server";
import { PublicKey } from "@solana/web3.js";
import { cdnCacheHeaders } from "@/lib/http-cache";
import { checkPremiumEligibility } from "@/services/premium/eligibility";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Public eligibility progress (no auth): stake/hold legs vs thresholds for
 * any wallet. Both legs are public on-chain data (stake accounts and token
 * balances), so showing progress before the unlock signature leaks nothing
 * private — it only returns what anyone can read from the chain directly.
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
  try {
    const eligibility = await checkPremiumEligibility(address);
    return NextResponse.json(
      { success: true, data: { wallet: address, ...eligibility } },
      { headers: cdnCacheHeaders(30, { maxAge: 0 }) }
    );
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
