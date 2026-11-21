import { NextResponse } from "next/server";
import { getLiquidStakingAdapter } from "@/services/liquid-staking";
import { LAMPORTS_PER_SOL } from "@solana/web3.js";
import { normalizeReferrer } from "@/lib/liquid-staking/referral";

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
  const { amountSol, wallet, network, provider, referrer } = (body ?? {}) as {
    amountSol?: unknown;
    wallet?: unknown;
    network?: unknown;
    provider?: unknown;
    referrer?: unknown;
  };
  const net = network === "devnet" ? "devnet" : "mainnet-beta";
  const providerId = provider === "jito" ? "jito" : "marinade";
  if (typeof wallet !== "string" || !PUBKEY_RE.test(wallet)) {
    return NextResponse.json({ success: false, error: "A valid wallet address is required.", data: null }, { status: 400 });
  }
  const amount = Number(amountSol);
  if (!Number.isFinite(amount) || amount <= 0) {
    return NextResponse.json({ success: false, error: "amountSol must be a positive number.", data: null }, { status: 400 });
  }

  try {
    const adapter = getLiquidStakingAdapter(providerId);
    const minDeposit = await adapter.getMinimumDepositSol(net);
    if (amount < minDeposit) {
      return NextResponse.json(
        { success: false, error: `Amount below minimum (${minDeposit} SOL).`, data: null },
        { status: 400 }
      );
    }
    const amountLamports = Math.round(amount * LAMPORTS_PER_SOL);
    // Never trust a client-supplied fee amount or address. The referrer is
    // canonicalized here; invalid/self/blocked values simply mean no referral.
    const validatedReferrer = normalizeReferrer(referrer, wallet);
    const result = await adapter.prepareDeposit({
      network: net,
      wallet,
      amountLamports,
      referrer: validatedReferrer,
    });
    return NextResponse.json({ success: true, error: null, data: result });
  } catch (err) {
    return NextResponse.json(
      { success: false, error: err instanceof Error ? err.message : "Prepare failed.", data: null },
      { status: 503 }
    );
  }
}
