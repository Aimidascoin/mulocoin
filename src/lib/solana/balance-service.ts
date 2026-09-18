import { SOL_USD_REFERENCE } from "@/lib/constants";

export interface VerifiedPrices {
  solUsd: number | null;
  muloUsd: number | null;
}

export async function fetchVerifiedPrices(): Promise<VerifiedPrices> {
  const solUsd =
    SOL_USD_REFERENCE && Number(SOL_USD_REFERENCE) > 0
      ? Number(SOL_USD_REFERENCE)
      : null;
  if (typeof window === "undefined") {
    return { solUsd, muloUsd: null };
  }
  try {
    const res = await fetch("/api/market", { cache: "no-store" });
    if (!res.ok) return { solUsd, muloUsd: null };
    const json = (await res.json()) as {
      status?: string;
      priceUsd?: number | null;
    };
    if (json.status === "ready" && typeof json.priceUsd === "number" && json.priceUsd > 0) {
      return { solUsd, muloUsd: json.priceUsd };
    }
    return { solUsd, muloUsd: null };
  } catch (err) {
    console.error("Fetching verified prices failed:", err);
    return { solUsd, muloUsd: null };
  }
}