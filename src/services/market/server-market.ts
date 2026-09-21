import { assertServerOnly } from "@/lib/server-safe";
import {
  buildProviderVerification,
  tradingEnabled,
  getTradingProvider,
} from "@/lib/trading/provider";
import type { TokenMarket } from "@/lib/trading/types";
import { MULOCOIN } from "@/lib/mulocoin";

assertServerOnly();

const WSOL_MINT = "So11111111111111111111111111111111111111112";

export interface PublicMarketData {
  status: "ready" | "unavailable" | "error";
  tradingEnabled: boolean;
  tradingDisabledReason: string | null;
  market: {
    name: string;
    baseSymbol: string;
    quoteSymbol: string;
    baseMint: string;
    decimals: number;
    priceSol: number | null;
    priceUsd: number | null;
    realSolReserves: number;
    realTokenReserves: number;
    virtualSolReserves: number;
    virtualTokenReserves: number;
    progress: number;
    graduated: boolean;
    bondingCurveAddress: string | null;
    creator: string | null;
    priceSource: "pumpfun" | "none";
    priceUsdSource: "jupiter" | "coingecko" | "none";
  } | null;
  updatedAt: number;
}

async function fetchJupiterPrices(
  mint: string
): Promise<{ mulo: number | null; sol: number | null }> {
  try {
    const json = (await fetch(
      `https://price.jup.ag/v6/price?ids=${mint},${WSOL_MINT}`,
      { cache: "no-store", signal: AbortSignal.timeout(8000) }
    ).then((r) => r.json())) as {
      data?: Record<string, { price?: string } | undefined>;
    } | null;
    const mulo = Number(json?.data?.[mint]?.price ?? 0);
    const sol = Number(json?.data?.[WSOL_MINT]?.price ?? 0);
    return {
      mulo: mulo > 0 ? mulo : null,
      sol: sol > 0 ? sol : null,
    };
  } catch {
    return { mulo: null, sol: null };
  }
}

let solUsdCache: { at: number; price: number | null } = {
  at: 0,
  price: null,
};

async function fetchSolUsdCoinGecko(): Promise<number | null> {
  if (solUsdCache.price !== null && Date.now() - solUsdCache.at < 60_000) {
    return solUsdCache.price;
  }
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 2500);
    const res = await fetch(
      "https://api.coingecko.com/api/v3/simple/price?ids=solana&vs_currencies=usd",
      { signal: controller.signal, cache: "no-store" }
    );
    clearTimeout(timer);
    if (!res.ok) return null;
    const json = (await res.json()) as { solana?: { usd?: number } };
    const price = json.solana?.usd ?? null;
    solUsdCache = { at: Date.now(), price };
    return price;
  } catch {
    return null;
  }
}

export async function fetchPublicMarketData(): Promise<PublicMarketData> {
  const [verification, provider, prices] = await Promise.all([
    buildProviderVerification(),
    getTradingProvider(),
    fetchJupiterPrices(MULOCOIN.mint),
  ]);

  const market: TokenMarket | null = verification.marketExists
    ? await provider.getMarket(MULOCOIN.mint)
    : null;

  const tradingEnabledNow = tradingEnabled(verification);
  const tradingDisabledReason = tradingEnabledNow
    ? null
    : "Trading temporarily unavailable: network verification failed. Live trading is disabled until the infrastructure reports a verified mainnet environment.";

  if (!market) {
    return {
      status: "unavailable",
      tradingEnabled: false,
      tradingDisabledReason,
      market: null,
      updatedAt: Date.now(),
    };
  }

  const hasLivePrice = market.priceSOL > 0 || market.realSolReserves > 0;

  let priceUsd: number | null = null;
  let priceUsdSource: "jupiter" | "coingecko" | "none" = "none";

  if (prices.mulo !== null) {
    priceUsd = prices.mulo;
    priceUsdSource = "jupiter";
  }
  if (priceUsd === null && market.priceSOL > 0) {
    const solUsd = prices.sol ?? (await fetchSolUsdCoinGecko());
    if (solUsd !== null) {
      priceUsd = market.priceSOL * solUsd;
      priceUsdSource = prices.sol !== null ? "jupiter" : "coingecko";
    }
  }

  return {
    status: hasLivePrice ? "ready" : "unavailable",
    tradingEnabled: tradingEnabledNow,
    tradingDisabledReason,
    market: {
      name: market.name,
      baseSymbol: market.baseSymbol,
      quoteSymbol: market.quoteSymbol,
      baseMint: market.baseMint,
      decimals: market.decimals,
      priceSol:
        market.priceSOL > 0 || market.realSolReserves > 0 ? market.priceSOL : null,
      priceUsd,
      realSolReserves: market.realSolReserves,
      realTokenReserves: market.realTokenReserves,
      virtualSolReserves: market.virtualSolReserves,
      virtualTokenReserves: market.virtualTokenReserves,
      progress: market.progress,
      graduated: market.graduated,
      bondingCurveAddress: market.bondingCurveAddress,
      creator: market.creator,
      priceSource: hasLivePrice ? "pumpfun" : "none",
      priceUsdSource,
    },
    updatedAt: Date.now(),
  };
}