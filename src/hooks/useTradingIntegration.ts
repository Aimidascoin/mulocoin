"use client";

import { useCallback, useEffect, useState } from "react";
import type { TradingIntegrationConfig } from "@/types";
import { fetchTradingConfig } from "@/services/trading/service";

const EMPTY: TradingIntegrationConfig = {
  configured: false,
  provider: "pumpfun",
  programId: "",
  partnerAddress: "",
  partnerFeeRatio: 0,
  feesEnabled: false,
};

export function useTradingIntegration() {
  const [config, setConfig] = useState<TradingIntegrationConfig>(EMPTY);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    const result = await fetchTradingConfig();
    setConfig(result.config);
    setError(result.error ?? null);
    setLoading(false);
  }, []);

  useEffect(() => {
    const id = setTimeout(load, 0);
    return () => clearTimeout(id);
  }, [load]);

  return { config, loading, error, reload: load };
}