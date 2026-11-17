import { NextResponse } from "next/server";
import { getLiquidStakingAdapter } from "@/services/liquid-staking";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const PUBKEY_RE = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ success: false, error: "Invalid JSON body.", data: null }, { status: 400 });
  }
  const { signature, wallet, network, provider } = (body ?? {}) as {
    signature?: unknown;
    wallet?: unknown;
    network?: unknown;
    provider?: unknown;
  };
  const net = network === "devnet" ? "devnet" : "mainnet-beta";
  const providerId = provider === "jito" ? "jito" : "marinade";
  if (typeof signature !== "string" || signature.length < 32) {
    return NextResponse.json({ success: false, error: "A transaction signature is required.", data: null }, { status: 400 });
  }
  if (typeof wallet !== "string" || !PUBKEY_RE.test(wallet)) {
    return NextResponse.json({ success: false, error: "A valid wallet address is required.", data: null }, { status: 400 });
  }

  try {
    const adapter = getLiquidStakingAdapter(providerId);
    const result = await adapter.verifyDeposit({ network: net, signature, wallet });
    if (!result.verified) {
      return NextResponse.json({ success: false, error: "Deposit not confirmed.", data: result }, { status: 409 });
    }
    return NextResponse.json({ success: true, error: null, data: result });
  } catch (err) {
    return NextResponse.json(
      { success: false, error: err instanceof Error ? err.message : "Verify failed.", data: null },
      { status: 503 }
    );
  }
}
