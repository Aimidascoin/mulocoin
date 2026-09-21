import type { MarketData } from "@/types";
import { DEMO_MODE } from "@/lib/constants";
import { demoMarketData } from "@/lib/demo";

const UNAVAILABLE: MarketData = {
  status: "unavailable",
  priceUsd: null,
  priceSol: null,
  source: "none",
  updatedAt: null,
  marketCapUsd: null,
  circulatingSupply: null,
  change24hPct: null,
  volume24hUsd: null,
  liquidityUsd: null,
};

const ERROR: MarketData = {
  ...UNAVAILABLE,
  status: "error",
  error: "Market data temporarily unavailable.",
};

interface PublicMarketResponse {
  status: "ready" | "unavailable" | "error";
  tradingEnabled: boolean;
  market: {
    name: string;
    priceSol: number | null;
    priceUsd: number | null;
    priceSource: "pumpfun" | "none";
    priceUsdSource: "jupiter" | "coingecko" | "none";
    progress: number;
    graduated: boolean;
    virtualSolReserves: number;
  } | null;
  updatedAt: number;
}

export async function fetchMarketData(): Promise<MarketData> {
  if (DEMO_MODE) return demoMarketData();
  try {
    const res = await fetch("/api/market", { cache: "no-store" });
    const json = (await res.json().catch(() => null)) as {
      success?: boolean;
      data?: PublicMarketResponse;
    } | null;
    if (!json?.success || !json?.data) {
      return UNAVAILABLE;
    }
    const payload = json.data;
    const market = payload.market;
    const hasUsd =
      market?.priceUsd !== null &&
      market?.priceUsd !== undefined &&
      market.priceUsd > 0;
    return {
      status: payload.status,
      priceUsd: hasUsd ? (market?.priceUsd ?? null) : null,
      priceSol:
        market?.priceSol !== null && market?.priceSol !== undefined
          ? market.priceSol
          : null,
      source:
        market?.priceSol !== null && market?.priceSol !== undefined
          ? market.priceSource
          : "none",
      updatedAt: payload.updatedAt,
      marketCapUsd: null,
      circulatingSupply: null,
      change24hPct: null,
      volume24hUsd: null,
      liquidityUsd: null,
    };
  } catch (err) {
    console.error("Market data fetch error:", err);
    return ERROR;
  }
}