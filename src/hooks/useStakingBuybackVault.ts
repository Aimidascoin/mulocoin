"use client";

import { useCallback, useEffect, useState } from "react";
import { sharedGet } from "@/lib/http/shared-get";

export interface StakingBuybackVault {
  address: string;
  balanceSol: number;
  thresholdSol: number;
  buybackFeePct: number;
  status: "threshold_reached" | "accumulating";
  lastUpdated: number;
}

/**
 * Live, read-only view of the wallet that accumulates the MULO buyback share
 * of staking deposit fees. Re-reads every 30s so the panel tracks real on-chain
 * balance changes. No wallet signature and no backend fund movement involved.
 */
export function useStakingBuybackVault(refreshMs = 30_000) {
  const [data, setData] = useState<StakingBuybackVault | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await sharedGet("/api/liquid-staking/fee-vault");
      const json = (await res.json().catch(() => null)) as {
        success?: boolean;
        error?: string | null;
        data?: StakingBuybackVault | null;
      } | null;
      if (!res.ok || !json?.success || !json.data) {
        throw new Error(json?.error ?? "Buyback wallet is temporarily unreadable.");
      }
      setData(json.data);
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Buyback wallet is temporarily unreadable.");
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

  return { data, loading, error, reload: load };
}
