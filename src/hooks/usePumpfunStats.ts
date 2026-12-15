"use client";

import { useCallback, useEffect, useState } from "react";
import { sharedGet } from "@/lib/http/shared-get";

export interface PumpfunStatsData {
  status: "ready" | "partial" | "unavailable";
  stats: {
    buys: number;
    sells: number;
    buyers: number;
    sellers: number;
    buyVolumeSol: number;
    sellVolumeSol: number;
    volumeSol: number;
    buyVolumeUsd: number | null;
    sellVolumeUsd: number | null;
    volumeUsd: number | null;
    priceChangePct: { m5: number | null; h1: number | null; h24: number | null };
  } | null;
  audit: {
    holders: number | null;
    externalHolders: number | null;
    top10Pct: number | null;
    devPct: number | null;
    snipers: number | null;
    bundlers: number | null;
    totalFeesSol: number | null;
    treasury: string | null;
  } | null;
  pool: {
    pairedWith: string;
    priceUsd: number | null;
    priceSol: number | null;
    marketCapUsd: number | null;
    liquiditySol: number | null;
    liquidityUsd: number | null;
    graduationPct: number | null;
  } | null;
  solUsd: number | null;
  error?: string;
}

export interface UsePumpfunStatsResult {
  data: PumpfunStatsData;
  reload: () => void;
}

const STARTUP: PumpfunStatsData = {
  status: "unavailable",
  stats: null,
  audit: null,
  pool: null,
  solUsd: null,
};

export function usePumpfunStats(
  refreshMs = 45_000,
  initial?: PumpfunStatsData | null
): UsePumpfunStatsResult {
  const [data, setData] = useState<PumpfunStatsData>(() => initial ?? STARTUP);

  const load = useCallback(async () => {
    try {
      const res = await sharedGet("/api/mulocoin/pumpstats");
      const json = (await res.json().catch(() => null)) as {
        success?: boolean;
        data?: PumpfunStatsData;
      } | null;
      if (json?.success && json?.data) {
        setData(json.data);
      }
    } catch (err) {
      console.error("Pumpfun stats error:", err);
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

  return { data, reload: load };
}