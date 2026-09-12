import { NextResponse } from "next/server";
import { buildTokenMetadata, resolveLaunchDescription } from "@/lib/dbc/metadata";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * On-the-fly token metadata (Metaplex standard JSON) for pools launched
 * through the Game 2 launchpad. The URI baked into the on-chain metadata at
 * pool creation points here; explorers and aggregators fetch it live.
 */
export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const name = params.get("token_name") ?? "MuloCoin";
  const symbol = params.get("token_symbol") ?? "MULO";
  const metadata = buildTokenMetadata({
    name,
    symbol,
    description:
      params.get("description") ?? resolveLaunchDescription(name, symbol) ?? "",
    image: params.get("image") ?? undefined,
    website: params.get("website") ?? undefined,
    twitter: params.get("twitter") ?? undefined,
    telegram: params.get("telegram") ?? undefined,
  });

  return NextResponse.json(metadata, {
    headers: {
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "GET",
      "Cache-Control": "public, s-maxage=3600, stale-while-revalidate=3600",
    },
  });
}