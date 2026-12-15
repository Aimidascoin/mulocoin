import { NextResponse } from "next/server";
import { MarinadeAdapter } from "@/services/liquid-staking/providers/marinade/adapter";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const PUBKEY_RE = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;

/** Delayed-unstake tickets for a wallet (Marinade only; Jito has none). */
export async function GET(request: Request) {
  const url = new URL(request.url);
  const wallet = url.searchParams.get("wallet") ?? "";
  if (!PUBKEY_RE.test(wallet)) {
    return NextResponse.json(
      { success: false, error: "A valid wallet address is required.", data: null },
      { status: 400 }
    );
  }
  const net = url.searchParams.get("network") === "devnet" ? "devnet" : "mainnet-beta";
  try {
    const tickets = await new MarinadeAdapter().listDelayedTickets({
      network: net,
      wallet,
    });
    return NextResponse.json({ success: true, error: null, data: { tickets } });
  } catch (err) {
    return NextResponse.json(
      { success: false, error: err instanceof Error ? err.message : "Failed to list delayed tickets.", data: null },
      { status: 503 }
    );
  }
}
