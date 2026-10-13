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
  error: "Fee earnings are not readable right now.",
};

/**
 * The buyback "fund" is the live creator fee earnings balance: in the
 * pump.fun model there is no vault account, so this reads the partner
 * wallet (where earnings accrue) against the buyback threshold. Buybacks
 * themselves are executed manually by the team, never by contract.
 */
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
      const res = await fetch("/api/mulocoin/creator-vault", {
        cache: "no-store",
      });
      const json = (await res.json().catch(() => null)) as {
        success?: boolean;
        data?: { status?: string; balanceSol?: number | null };
      } | null;
      const balance = json?.success ? (json.data?.balanceSol ?? null) : null;
      if (json?.data?.status === "ready" && typeof balance === "number") {
        setData({
          status: "ready",
          balanceSol: balance,
          thresholdSol: MULOCOIN.buybackThresholdSol,
          vaultStatus:
            balance >= MULOCOIN.buybackThresholdSol
              ? "threshold_reached"
              : "accumulating",
          source: "pumpfun",
        });
      } else {
        setData(NOT_AVAILABLE);
      }
    } catch {
      setData({
        ...NOT_AVAILABLE,
        status: "error",
        error: "Fee earnings temporarily unreadable.",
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
