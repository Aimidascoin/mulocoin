import { NextResponse } from "next/server";
import { MarinadeAdapter } from "@/services/liquid-staking/providers/marinade/adapter";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const PUBKEY_RE = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;

/** Build (unsigned) a Marinade delayed-unstake ticket claim transaction. */
export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ success: false, error: "Invalid JSON body.", data: null }, { status: 400 });
  }
  const { wallet, ticket, network } = (body ?? {}) as {
    wallet?: unknown;
    ticket?: unknown;
    network?: unknown;
  };
  if (typeof wallet !== "string" || !PUBKEY_RE.test(wallet)) {
    return NextResponse.json({ success: false, error: "A valid wallet address is required.", data: null }, { status: 400 });
  }
  if (typeof ticket !== "string" || !PUBKEY_RE.test(ticket)) {
    return NextResponse.json({ success: false, error: "A valid ticket address is required.", data: null }, { status: 400 });
  }
  const net = network === "devnet" ? "devnet" : "mainnet-beta";
  try {
    const result = await new MarinadeAdapter().prepareExitClaim({
      network: net,
      wallet,
      ticket,
    });
    return NextResponse.json({ success: true, error: null, data: result });
  } catch (err) {
    return NextResponse.json(
      { success: false, error: err instanceof Error ? err.message : "Exit claim prepare failed.", data: null },
      { status: 503 }
    );
  }
}
