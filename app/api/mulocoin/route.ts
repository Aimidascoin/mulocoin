import { NextResponse } from "next/server";
import { PublicKey } from "@solana/web3.js";
import { MULOCOIN } from "@/lib/mulocoin";
import { getServerConnection } from "@/services/solana/server";
import { getHeliusRpcUrl } from "@/services/helius/server";
import { fromBaseUnits } from "@/lib/formatting";
import { cdnCacheHeaders } from "@/lib/http-cache";

export const runtime = "nodejs";

interface HeliusAsset {
  content?: {
    metadata?: {
      name?: string;
      symbol?: string;
      description?: string;
    };
    links?: { image?: string };
    json_uri?: string;
  };
}

export async function GET() {
  const heliusUrl = getHeliusRpcUrl();
  const connection = getServerConnection();
  const mint = new PublicKey(MULOCOIN.mint);

  let helius: HeliusAsset | null = null;
  if (heliusUrl) {
    try {
      const res = await fetch(heliusUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          jsonrpc: "2.0",
          id: "mulocoin-metadata",
          method: "getAsset",
          params: { id: MULOCOIN.mint },
        }),
        cache: "no-store",
      });
      const json = await res.json();
      if (json?.result) {
        helius = json.result as HeliusAsset;
      }
    } catch (err) {
      console.error("Helius metadata fetch failed:", err);
    }
  }

  let mintInfo:
    | {
        decimals: number;
        supply: number;
        mintAuthority: string | null;
        freezeAuthority: string | null;
      }
    | null = null;

  try {
    const accountInfo = await connection.getParsedAccountInfo(mint);
    const value = accountInfo.value;
    if (value) {
      const parsed = (
        value.data as {
          parsed?: {
            info?: {
              decimals?: number;
              supply?: string;
              mintAuthority?: string;
              freezeAuthority?: string;
            };
          };
        }
      ).parsed;
      const info = parsed?.info;
      if (info) {
        const decimals = info.decimals ?? MULOCOIN.decimals;
        const baseSupply = info.supply ? Number(info.supply) : 0;
        mintInfo = {
          decimals,
          supply: fromBaseUnits(baseSupply, decimals),
          mintAuthority: info.mintAuthority ?? null,
          freezeAuthority: info.freezeAuthority ?? null,
        };
      }
    }
  } catch (err) {
    console.error("Mint account fetch failed:", err);
  }

  if (!mintInfo) {
    return NextResponse.json({
      success: false,
      error: "MULO mint account not found on chain",
      data: {
        status: "unavailable",
        name: MULOCOIN.name,
        symbol: MULOCOIN.symbol,
        mint: MULOCOIN.mint,
        decimals: MULOCOIN.decimals,
        supply: 0,
        error: "Awaiting on-chain data",
      },
    });
  }

  return NextResponse.json({
    success: true,
    data: {
      status: "ready",
      name: helius?.content?.metadata?.name || MULOCOIN.name,
      symbol: helius?.content?.metadata?.symbol || MULOCOIN.symbol,
      mint: MULOCOIN.mint,
      decimals: mintInfo.decimals,
      supply: mintInfo.supply,
      description: helius?.content?.metadata?.description,
      imageUrl: helius?.content?.links?.image,
      jsonUri: helius?.content?.json_uri,
      mintAuthority: mintInfo.mintAuthority,
      freezeAuthority: mintInfo.freezeAuthority,
    },
  }, { headers: cdnCacheHeaders(60, { maxAge: 0 }) });
}