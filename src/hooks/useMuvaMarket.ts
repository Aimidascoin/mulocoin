"use client";

import { useCallback, useEffect, useState } from "react";
import type { MuvaMarketSnapshot } from "@/services/muva/market";
import { sharedGet } from "@/lib/http/shared-get";

const INITIAL: MuvaMarketSnapshot = {
  status: "unavailable",
  error: undefined,
  solUsd: null,
  pool: {
    enabled: false,
    curveComplete: false,
    priceSol: 0,
    priceUsd: null,
    marketCapSol: 0,
    marketCapUsd: null,
    liquiditySol: 0,
    liquidityUsd: null,
    progressPct: 0,
    migrationThresholdSol: null,
    baseReserve: 0,
    quoteReserve: 0,
  },
  metadata: {
    name: "Mulo Vault",
    symbol: "MUVA",
    mint: "",
    pool: "",
    config: "",
    baseVault: "",
    quoteVault: "",
    creator: "",
    description: "",
  },
};

export function useMuvaMarket(refreshMs = 10_000) {
  const [data, setData] = useState<MuvaMarketSnapshot>(INITIAL);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    try {
      const res = await sharedGet("/api/muva/market");
      const json = (await res.json()) as {
        success: boolean;
        data: MuvaMarketSnapshot;
      };
      if (json.success && json.data) setData(json.data);
    } catch {
      // keep last known data on transient failures
    } finally {
      setLoading(false);
    }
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