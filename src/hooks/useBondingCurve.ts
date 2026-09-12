"use client";

import { useCallback, useEffect, useState } from "react";
import type { BondingCurveState } from "@/types";
import { MULOCOIN } from "@/lib/mulocoin";
import { DEMO_MODE } from "@/lib/constants";
import { demoBondingCurve } from "@/lib/demo";

const NOT_AVAILABLE: BondingCurveState = {
  status: "unavailable",
  currentSol: null,
  targetSol: MULOCOIN.graduationTargetSol,
  progressPct: null,
  source: "none",
};

export function useBondingCurve() {
  const [data, setData] = useState<BondingCurveState>({
    status: "loading",
    currentSol: null,
    targetSol: MULOCOIN.graduationTargetSol,
    progressPct: null,
    source: "none",
  });

  const load = useCallback(async () => {
    if (DEMO_MODE) {
      setData(demoBondingCurve());
      return;
    }
    try {
      const res = await fetch("/api/mulocoin/bonding-curve", {
        cache: "no-store",
      });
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
        error: "Failed to load bonding curve.",
      });
    }
  }, []);

  useEffect(() => {
    const id = setTimeout(load, 0);
    const poll = setInterval(load, 30_000);
    return () => {
      clearTimeout(id);
      clearInterval(poll);
    };
  }, [load]);

  return { data, reload: load };
}