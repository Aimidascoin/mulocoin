import { NextResponse } from "next/server";
import { PublicKey } from "@solana/web3.js";
import { MULOCOIN } from "@/lib/mulocoin";
import { bondingCurvePda } from "@/lib/trading/pumpfun/constants";
import { getServerConnection } from "@/services/solana/server";
import { fromBaseUnits } from "@/lib/formatting";
import { cdnCacheHeaders } from "@/lib/http-cache";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const connection = getServerConnection();
  const mint = new PublicKey(MULOCOIN.mint);
  const totalSupply: number = MULOCOIN.totalSupply;

  let circulatingSupply: number = totalSupply;

  try {
    const curvePda = bondingCurvePda(mint);
    const accounts = await connection.getParsedTokenAccountsByOwner(curvePda, {
      mint,
    });
    let locked = 0;
    for (const { account } of accounts.value) {
      const parsed = (account.data as { parsed?: { info?: { tokenAmount?: { amount?: string } } } })
        ?.parsed;
      const base = parsed?.info?.tokenAmount?.amount;
      if (base) {
        locked += fromBaseUnits(Number(base), MULOCOIN.decimals);
      }
    }
    circulatingSupply = Math.max(0, totalSupply - locked);
  } catch (err) {
    console.error("Circulating supply computation failed:", err);
  }

  return NextResponse.json(
    {
      total_supply: totalSupply,
      circulating_supply: Math.round(circulatingSupply),
      burned: 0,
      symbol: MULOCOIN.ticker,
      mint: MULOCOIN.mint,
    },
    {
      // Polled every 60s; a 30s CDN window serves most polls from the edge.
      headers: cdnCacheHeaders(90, { maxAge: 0 }),
    }
  );
}