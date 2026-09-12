import { NextResponse } from "next/server";
import { PublicKey } from "@solana/web3.js";
import { fetchWalletSnapshot } from "@/services/solana/server-balances";
import { MULO_MINT } from "@/lib/constants";

export const runtime = "nodejs";

const WSOL_MINT = "So11111111111111111111111111111111111111112";

export async function GET(
  _request: Request,
  context: { params: Promise<{ address: string }> }
) {
  const { address } = await context.params;
  if (!isValidPubkey(address)) {
    return NextResponse.json(
      { success: false, error: "Invalid wallet address." },
      { status: 400 }
    );
  }

  const { priceUsd, solPriceUsd } = await fetchPrices();

  const snapshot = await fetchWalletSnapshot(address);

  const muloValueUsd =
    snapshot.muloBalance !== null && priceUsd !== null
      ? snapshot.muloBalance * priceUsd
      : null;
  const solValueUsd =
    snapshot.solBalance !== null && solPriceUsd !== null
      ? snapshot.solBalance * solPriceUsd
      : null;
  const totalValueUsd =
    muloValueUsd !== null || solValueUsd !== null
      ? (muloValueUsd ?? 0) + (solValueUsd ?? 0)
      : null;

  return NextResponse.json({
    success: true,
    data: {
      address,
      solBalance: snapshot.solBalance,
      muloBalance: snapshot.muloBalance,
      priceUsd,
      muloValueUsd,
      solValueUsd,
      totalValueUsd,
      avgEntry: null,
      realizedPnl: null,
      unrealizedPnl: null,
      pnlUnavailable: true,
      pnlReason:
        "Insufficient transaction history to compute entry price or P/L.",
    },
  });
}

async function fetchPrices(): Promise<{ priceUsd: number | null; solPriceUsd: number | null }> {
  try {
    const json = (await fetch(
      `https://price.jup.ag/v6/price?ids=${MULO_MINT},${WSOL_MINT}`,
      { cache: "no-store", signal: AbortSignal.timeout(8000) }
    ).then((r) => r.json())) as {
      data?: Record<string, { price?: string } | undefined>;
    } | null;
    const mulo = Number(json?.data?.[MULO_MINT]?.price ?? 0);
    const sol = Number(json?.data?.[WSOL_MINT]?.price ?? 0);
    return {
      priceUsd: mulo > 0 ? mulo : null,
      solPriceUsd: sol > 0 ? sol : null,
    };
  } catch {
    return { priceUsd: null, solPriceUsd: null };
  }
}

function isValidPubkey(value: string): boolean {
  try {
    new PublicKey(value);
    return true;
  } catch {
    return false;
  }
}