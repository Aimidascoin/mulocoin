"use client";

import { useEffect, useState } from "react";
import type { RateBaselines } from "@/lib/staking/rate-growth";

type Provider = "marinade" | "jito";
type BaselinesByProvider = Partial<Record<Provider, RateBaselines>>;

const TTL_MS = 30 * 60 * 1000;
const cache = new Map<Provider, { at: number; baselines: RateBaselines }>();

async function fetchBaselines(provider: Provider): Promise<RateBaselines> {
  const hit = cache.get(provider);
  if (hit && Date.now() - hit.at < TTL_MS) return hit.baselines;

  const res = await fetch(`/api/liquid-staking/rate-history?provider=${provider}`, {
    cache: "no-store",
  });
  const json = await res.json();
  if (!res.ok || !json?.success) {
    throw new Error(json?.error ?? "Rate history unavailable.");
  }
  const baselines = (json?.data?.baselines ?? {}) as RateBaselines;
  cache.set(provider, { at: Date.now(), baselines });
  return baselines;
}

/**
 * Real historical SOL exchange rates and the measured % change for both liquid
 * staking tokens. Loaded on mount and refreshed every 30 minutes (the same
 * window as the server/client cache), so a page left open keeps picking up real
 * rate movement automatically. A transient failure keeps the last good values
 * instead of blanking the bars.
 */
export function useLstRateHistory() {
  const [baselines, setBaselines] = useState<BaselinesByProvider>({});
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;

    const load = async () => {
      const results = await Promise.allSettled(
        (["marinade", "jito"] as const).map(async (provider) => ({
          provider,
          data: await fetchBaselines(provider),
        }))
      );
      if (cancelled) return;
      const next: BaselinesByProvider = {};
      for (const result of results) {
        if (result.status === "fulfilled") next[result.value.provider] = result.value.data;
      }
      // Keep the previous reading on a total failure rather than showing empty bars.
      setBaselines((prev) => (Object.keys(next).length ? { ...prev, ...next } : prev));
      setLoading(false);
    };

    void load();
    const interval = setInterval(() => void load(), TTL_MS);
    return () => {
      cancelled = true;
      clearInterval(interval);
    };
  }, []);

  return { baselines, loading };
}
