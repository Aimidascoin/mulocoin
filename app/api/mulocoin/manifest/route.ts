import { NextResponse } from "next/server";
import { PublicKey } from "@solana/web3.js";
import { MULOCOIN } from "@/lib/mulocoin";
import { MULO_MINT } from "@/lib/constants";
import { getServerConnection } from "@/services/solana/server";
import { buildTrustPack } from "@/services/trust/pack";
import { buildMuloManifest } from "@/services/manifest/build";
import { readBondingCurve, buildPumpFunMarket } from "@/lib/trading/pumpfun/curve";
import { bondingCurvePda } from "@/lib/trading/pumpfun/constants";
import { fromBaseUnits } from "@/lib/formatting";
import type { BondingCurveState } from "@/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

async function readCurve(): Promise<BondingCurveState> {
  const targetSol = MULOCOIN.graduationTargetSol;
  try {
    const curve = await readBondingCurve(
      getServerConnection(),
      new PublicKey(MULO_MINT)
    );
    if (!curve.state) {
      return {
        status: "unavailable",
        currentSol: null,
        targetSol,
        progressPct: null,
        source: "none",
      };
    }
    const market = buildPumpFunMarket(curve.state, MULO_MINT, curve.bondingCurve);
    return {
      status: "ready",
      currentSol: market.virtualSolReserves,
      targetSol,
      progressPct: Math.min(100, (market.virtualSolReserves / targetSol) * 100),
      source: "pumpfun",
    };
  } catch (err) {
    console.error("Manifest curve fetch failed:", err);
    return {
      status: "unavailable",
      currentSol: null,
      targetSol,
      progressPct: null,
      source: "none",
    };
  }
}

async function readSupply(): Promise<{
  totalSupply: number;
  circulatingSupply: number;
  lockedInCurve: number;
  burned: number;
  symbol: string;
  mint: string;
} | null> {
  try {
    const connection = getServerConnection();
    const mint = new PublicKey(MULO_MINT);
    const totalSupply: number = MULOCOIN.totalSupply;
    let circulatingSupply: number = totalSupply;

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

    return {
      totalSupply,
      circulatingSupply: Math.round(circulatingSupply),
      lockedInCurve: Math.round(locked),
      burned: 0,
      symbol: MULOCOIN.ticker,
      mint: MULOCOIN.mint,
    };
  } catch (err) {
    console.error("Manifest supply fetch failed:", err);
    return null;
  }
}

export async function GET() {
  const [trust, curve, supply] = await Promise.all([
    buildTrustPack(),
    readCurve(),
    readSupply(),
  ]);

  const manifest = buildMuloManifest({ trust, curve, supply });

  return NextResponse.json(manifest, {
    headers: {
      "Cache-Control": "no-store, max-age=0, must-revalidate",
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "GET, OPTIONS",
      "Content-Type": "application/json",
    },
  });
}

export async function OPTIONS() {
  return new NextResponse(null, {
    status: 204,
    headers: {
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "GET, OPTIONS",
      "Access-Control-Allow-Headers": "Accept, Content-Type",
      "Access-Control-Max-Age": "86400",
    },
  });
}