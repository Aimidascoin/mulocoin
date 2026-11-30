import { SOL_USD_REFERENCE } from "@/lib/constants";
import { sharedGet } from "@/lib/http/shared-get";

export interface VerifiedPrices {
  solUsd: number | null;
  muloUsd: number | null;
}

interface MarketPayload {
  success?: boolean;
  data?: {
    status?: string;
    market?: {
      priceUsd?: number | null;
      priceSol?: number | null;
    } | null;
  };
}

function referenceSolUsd(): number | null {
  return SOL_USD_REFERENCE && Number(SOL_USD_REFERENCE) > 0
    ? Number(SOL_USD_REFERENCE)
    : null;
}

export async function fetchVerifiedPrices(): Promise<VerifiedPrices> {
  const reference = referenceSolUsd();
  if (typeof window === "undefined") {
    return { solUsd: reference, muloUsd: null };
  }
  try {
    const res = await sharedGet("/api/market");
    if (!res.ok) return { solUsd: reference, muloUsd: null };
    const json = (await res.json()) as MarketPayload;
    const market = json?.data?.market;
    const muloUsd =
      market?.priceUsd !== null &&
      market?.priceUsd !== undefined &&
      market.priceUsd > 0
        ? market.priceUsd
        : null;
    const priceSol =
      market?.priceSol !== null &&
      market?.priceSol !== undefined &&
      market.priceSol > 0
        ? market.priceSol
        : null;
    let solUsd = reference;
    if (solUsd === null && muloUsd !== null && priceSol !== null) {
      solUsd = muloUsd / priceSol;
    }
    return { solUsd, muloUsd };
  } catch (err) {
    console.error("Fetching verified prices failed:", err);
    return { solUsd: reference, muloUsd: null };
  }
}