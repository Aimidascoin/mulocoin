"use client";

import { useCallback, useEffect, useState } from "react";
import type { BuybackVault } from "@/types";
import { MULOCOIN } from "@/lib/mulocoin";
import { DEMO_MODE } from "@/lib/constants";
import { demoBuybackVault } from "@/lib/demo";

const NOT_AVAILABLE: BuybackVault = {
  status: "unavailable",
  balanceSol: null,
  thresholdSol: MULOCOIN.buybackThresholdSol,
  vaultStatus: "unavailable",
  error: "Buyback vault is not configured yet.",
};

export function useBuybackVault(refreshMs = 30_000) {
  const [data, setData] = useState<BuybackVault>({
    status: "loading",
    balanceSol: null,
    thresholdSol: MULOCOIN.buybackThresholdSol,
    vaultStatus: "unavailable",
  });

  const load = useCallback(async () => {
    if (DEMO_MODE) {
      setData({ ...demoBuybackVault(), source: "demo" });
      return;
    }
    try {
      const res = await fetch("/api/mulocoin/buyback-vault", {
        cache: "no-store",
      });
      const json = (await res.json().catch(() => null)) as {
        success?: boolean;
        data?: BuybackVault;
      } | null;
      if (json?.success && json?.data) {
        setData(json.data);
      } else {
        setData(NOT_AVAILABLE);
      }
    } catch {
      setData({
        ...NOT_AVAILABLE,
        status: "error",
        error: "Buyback vault data temporarily unavailable.",
      });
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