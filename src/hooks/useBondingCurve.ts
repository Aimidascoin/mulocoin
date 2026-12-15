"use client";

import { useCallback, useEffect, useState } from "react";
import type { BondingCurveState } from "@/types";
import { MULOCOIN } from "@/lib/mulocoin";
import { TRADE_EVENT } from "@/hooks/useRecentTrades";
import { sharedGet } from "@/lib/http/shared-get";

const NOT_AVAILABLE: BondingCurveState = {
  status: "unavailable",
  currentSol: null,
  targetSol: MULOCOIN.graduationTargetSol,
  progressPct: null,
  source: "none",
  virtualSolReserves: null,
  virtualTokenReserves: null,
};

export function useBondingCurve() {
  const [data, setData] = useState<BondingCurveState>({
    status: "loading",
    currentSol: null,
    targetSol: MULOCOIN.graduationTargetSol,
    progressPct: null,
    source: "none",
    virtualSolReserves: null,
    virtualTokenReserves: null,
  });

  const load = useCallback(async () => {
    try {
      const res = await sharedGet("/api/mulocoin/bonding-curve");
      const json = (await res.json().catch(() => null)) as {
        success?: boolean;
        data?: BondingCurveState;
        error?: string;
      } | null;
      if (json?.success && json?.data) {
        setData(json.data);
      } else {
        const reason = json?.error;
        setData(
          reason === "NOT_CONFIGURED"
            ? { ...NOT_AVAILABLE, error: "Bonding curve data unavailable." }
            : { ...NOT_AVAILABLE }
        );
      }
    } catch {
      setData({
        status: "error",
        currentSol: null,
        targetSol: MULOCOIN.graduationTargetSol,
        progressPct: null,
        source: "none",
        virtualSolReserves: null,
        virtualTokenReserves: null,
        error: "Failed to load bonding curve.",
      });
    }
  }, []);

  useEffect(() => {
    const id = setTimeout(load, 0);
    const poll = setInterval(load, 30_000);
    const onTrade = () => {
      load();
    };
    window.addEventListener(TRADE_EVENT, onTrade);
    return () => {
      clearTimeout(id);
      clearInterval(poll);
      window.removeEventListener(TRADE_EVENT, onTrade);
    };
  }, [load]);

  return { data, reload: load };
}