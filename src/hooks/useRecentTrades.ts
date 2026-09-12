"use client";

import { useCallback, useEffect, useState } from "react";
import type { Trade } from "@/types";
import { DEMO_MODE } from "@/lib/constants";
import { demoTrades, MULO_DEMO_WALLETS } from "@/lib/demo";

export interface TradesResult {
  status: "loading" | "ready" | "error" | "unavailable";
  trades: Trade[];
  available: boolean;
  source?: "demo" | "onchain";
  error?: string;
}

const INITIAL: TradesResult = {
  status: "loading",
  trades: [],
  available: false,
};

export function useRecentTrades(refreshMs = 15_000) {
  const [data, setData] = useState<TradesResult>(INITIAL);

  const load = useCallback(async () => {
    if (DEMO_MODE) {
      setData({
        status: "ready",
        trades: demoTrades().map((t) => ({
          ...t,
          wallet: t.wallet ?? MULO_DEMO_WALLETS.alice,
        })),
        available: true,
        source: "demo",
      });
      return;
    }
    try {
      const res = await fetch("/api/mulocoin/trades", { cache: "no-store" });
      const json = (await res.json().catch(() => null)) as {
        success?: boolean;
        data?: TradesResult;
      } | null;
      if (json?.success && json?.data) {
        setData(json.data);
      } else {
        setData({ ...INITIAL, status: "unavailable" });
      }
    } catch (err) {
      console.error("Trades error:", err);
      setData({ ...INITIAL, status: "error", error: "Failed to load trades." });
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