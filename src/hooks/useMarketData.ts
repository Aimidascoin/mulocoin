"use client";

import { useCallback, useEffect, useState } from "react";
import type { MarketData } from "@/types";
import { fetchMarketData } from "@/services/market/market-data";

const INITIAL: MarketData = {
  status: "loading",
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

export function useMarketData(refreshMs = 30_000) {
  const [data, setData] = useState<MarketData>(INITIAL);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    const next = await fetchMarketData();
    setData(next);
    setLoading(false);
  }, []);

  useEffect(() => {
    const timer = setTimeout(load, 0);
    const id = setInterval(load, refreshMs);
    return () => {
      clearTimeout(timer);
      clearInterval(id);
    };
  }, [load, refreshMs]);

  return { data, loading, reload: load };
}