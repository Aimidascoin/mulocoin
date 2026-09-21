import { NextResponse } from "next/server";
import { fetchPublicMarketData } from "@/services/market/server-market";
import { fetchRecentTrades } from "@/services/trades/feed";
import { getServerConnection } from "@/services/solana/server";
import { MULO_MINT } from "@/lib/constants";
import { fromBaseUnits } from "@/lib/formatting";
import { PublicKey } from "@solana/web3.js";
import { cdnCacheHeaders } from "@/lib/http-cache";

export const runtime = "nodejs";

export async function GET() {
  const [market, trades, holders] = await Promise.all([
    fetchPublicMarketData(),
    fetchRecentTrades(),
    fetchTopAccounts(),
  ]);

  return NextResponse.json(
    {
      success: true,
      data: {
        market,
        trades,
        holders,
        generatedAt: Date.now(),
      },
    },
    { headers: cdnCacheHeaders(60, { maxAge: 0 }) }
  );
}

async function fetchTopAccounts() {
  try {
    const connection = getServerConnection();
    const { value } = await connection.getTokenLargestAccounts(
      new PublicKey(MULO_MINT)
    );
    return {
      status: "ready",
      top: value.map((item) => {
        const amount = fromBaseUnits(BigInt(item.amount), item.decimals);
        const supplyBase = 1_000_000_000 * 10 ** item.decimals;
        return {
          owner: item.address?.toBase58() ?? null,
          amount,
          decimals: item.decimals,
          supplyPct: supplyBase > 0 ? Math.min(100, (amount / supplyBase) * 100) : 0,
        };
      }),
    };
  } catch (err) {
    console.error(
      "Top accounts unavailable:",
      err instanceof Error ? err.message : String(err)
    );
    return { status: "unavailable", top: [] };
  }
}