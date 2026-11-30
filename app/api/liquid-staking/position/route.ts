import { NextResponse } from "next/server";
import { getLiquidStakingAdapter } from "@/services/liquid-staking";
import { cdnCacheHeaders } from "@/lib/http-cache";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const PUBKEY_RE = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;

export async function GET(request: Request) {
  const url = new URL(request.url);
  const wallet = url.searchParams.get("wallet");
  const network = url.searchParams.get("network") === "devnet" ? "devnet" : "mainnet-beta";
  const providerId = url.searchParams.get("provider") === "jito" ? "jito" : "marinade";
  if (!wallet || !PUBKEY_RE.test(wallet)) {
    return NextResponse.json({ success: false, error: "A valid wallet query param is required.", data: null }, { status: 400 });
  }
  try {
    const adapter = getLiquidStakingAdapter(providerId);
    const position = await adapter.getPosition({ network, wallet });
    // Per-wallet position, polled by the staking page; a short CDN window
    // coalesces repeat reads without showing a stale stake for long.
    return NextResponse.json(
      { success: true, error: null, data: position },
      { headers: cdnCacheHeaders(15, { maxAge: 0 }) }
    );
  } catch (err) {
    return NextResponse.json(
      { success: false, error: err instanceof Error ? err.message : "Position lookup failed.", data: null },
      { status: 503 }
    );
  }
}
