import { NextResponse } from "next/server";
import { PublicKey } from "@solana/web3.js";
import { getPremiumWallet } from "@/lib/premium/auth";
import { sendTestAlert } from "@/services/premium/alert-delivery";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Sends a test message to the caller's stored Discord webhook so delivery
 * can be verified on demand instead of waiting for the next matching
 * alert. Requires a valid entitlement token for the same wallet.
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

  const result = await sendTestAlert(address);
  if (!result.sent) {
    return NextResponse.json(
      { success: false, error: result.error, data: null },
      { status: result.reason === "not_configured" ? 400 : 502 }
    );
  }
  return NextResponse.json({
    success: true,
    data: { sent: true, status: result.status },
  });
}
