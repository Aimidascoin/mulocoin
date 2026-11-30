import { NextResponse } from "next/server";
import { PublicKey } from "@solana/web3.js";
import { MULOCOIN, MULO_INTEGER_SUPPLY } from "@/lib/mulocoin";
import { getServerConnection } from "@/services/solana/server";
import { bondingCurvePda } from "@/lib/trading/pumpfun/constants";
import type { Holder } from "@/types";
import { cdnCacheHeaders } from "@/lib/http-cache";

export const runtime = "nodejs";

export async function GET() {
  try {
    const connection = getServerConnection();
    const mint = new PublicKey(MULOCOIN.mint);
    const curvePda = bondingCurvePda(mint).toBase58();
    const { value } = await connection.getTokenLargestAccounts(mint);

    const totalBaseSupply = Number(MULO_INTEGER_SUPPLY);

    const holders: Holder[] = [];
    const accountsWithOwner: { amountBase: number; owner: string }[] = [];

    for (let index = 0; index < value.length; index++) {
      const account = value[index];
      const balanceBase = Number(account.amount);
      let owner: string | null = null;
      try {
        const info = await connection.getParsedAccountInfo(account.address);
        const parsed = info.value
          ? (info.value.data as { parsed?: { info?: { owner?: string } } })
              .parsed?.info
          : null;
        owner = parsed?.owner ?? null;
      } catch {
        owner = null;
      }

      holders.push({
        rank: index + 1,
        owner: account.address.toBase58(),
        balanceMulo: Number(account.uiAmount ?? 0),
        supplyPct: totalBaseSupply > 0 ? (balanceBase / totalBaseSupply) * 100 : 0,
      });

      if (owner) {
        accountsWithOwner.push({ amountBase: balanceBase, owner });
      }
    }

    const protocolVaultOwners = new Set<string>();
    for (const a of accountsWithOwner) {
      if (a.owner !== curvePda && a.amountBase > totalBaseSupply * 0.5) {
        protocolVaultOwners.add(a.owner);
      }
    }
    const external = accountsWithOwner.filter(
      (a) => a.owner !== curvePda && !protocolVaultOwners.has(a.owner)
    );

    return NextResponse.json(
      {
        success: true,
        data: {
          status: "ready",
          holders,
          holderCount: holders.length,
          externalHolders: external.length,
          totalNonZero: holders.reduce(
            (sum, h) => sum + (h.balanceMulo > 0 ? 1 : 0),
            0
          ),
        },
      },
      { headers: cdnCacheHeaders(90, { maxAge: 0 }) }
    );
  } catch (err) {
    console.error(
      "Holder data unavailable:",
      err instanceof Error ? err.message : String(err)
    );
    return NextResponse.json({
      success: true,
      data: {
        status: "unavailable",
        holders: [],
        holderCount: null,
        externalHolders: null,
        totalNonZero: null,
        error: "Holder data unavailable (awaiting on-chain data).",
      },
    });
  }
}