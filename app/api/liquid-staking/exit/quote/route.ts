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
  const { wallet, tokenAmount, method, network, provider } = (body ?? {}) as {
    wallet?: unknown;
    tokenAmount?: unknown;
    method?: unknown;
    network?: unknown;
    provider?: unknown;
  };
  const net = network === "devnet" ? "devnet" : "mainnet-beta";
  const providerId = provider === "jito" ? "jito" : "marinade";
  if (typeof wallet !== "string" || !PUBKEY_RE.test(wallet)) {
    return NextResponse.json({ success: false, error: "A valid wallet address is required.", data: null }, { status: 400 });
  }
  const amount = Number(tokenAmount);
  if (!Number.isFinite(amount) || amount <= 0) {
    return NextResponse.json({ success: false, error: "tokenAmount must be a positive number.", data: null }, { status: 400 });
  }
  const m = method === "delayed" ? "delayed" : "instant";

  try {
    const adapter = getLiquidStakingAdapter(providerId);
    const quote = await adapter.getExitQuote({ network: net, wallet, tokenAmount: amount, method: m });
    return NextResponse.json({ success: true, error: null, data: quote });
  } catch (err) {
    return NextResponse.json(
      { success: false, error: err instanceof Error ? err.message : "Exit quote failed.", data: null },
      { status: 503 }
    );
  }
}
