import { NextResponse } from "next/server";
import { PublicKey, Connection } from "@solana/web3.js";
import { getServerConnection } from "@/services/solana/server";
import { MUVA } from "@/lib/muva";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export async function GET() {
  try {
    const connection: Connection = getServerConnection();

    const [vaultBase, mintSupply] = await Promise.all([
      connection
        .getTokenAccountBalance(new PublicKey(MUVA.baseVault))
        .then((r) => (r.value ? Number(r.value.uiAmount) : 0))
        .catch(() => 0),
      connection
        .getTokenSupply(new PublicKey(MUVA.mint))
        .then((r) => (r.value.uiAmount ?? 0))
        .catch(() => MUVA.totalSupply),
    ]);

    const totalSupply = mintSupply;
    const inVault = vaultBase;
    const circulating = Math.max(0, totalSupply - inVault);

    return NextResponse.json({
      success: true,
      data: {
        symbol: MUVA.symbol,
        name: MUVA.name,
        mint: MUVA.mint,
        decimals: MUVA.decimals,
        totalSupply,
        circulatingSupply: circulating,
        inVault,
        pool: MUVA.pool,
      },
    });
  } catch (error) {
    return NextResponse.json(
      {
        success: false,
        error: error instanceof Error ? error.message : "Failed to load supply",
      },
      { status: 500 }
    );
  }
}