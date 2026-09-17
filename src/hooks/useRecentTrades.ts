"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { Trade } from "@/types";
import { DEMO_MODE } from "@/lib/constants";
import { demoTrades, MULO_DEMO_WALLETS } from "@/lib/demo";

export const TRADE_EVENT = "mulocoin:new-trade";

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
  const newestSig = useRef<string | null>(null);

  const notifyNewTrade = useCallback((trades: Trade[]) => {
    const latest = trades[0]?.signature ?? null;
    if (latest && latest !== newestSig.current) {
      newestSig.current = latest;
      window.dispatchEvent(new CustomEvent(TRADE_EVENT));
    }
  }, []);

  const load = useCallback(async () => {
    if (DEMO_MODE) {
      const trades = demoTrades().map((t) => ({
        ...t,
        wallet: t.wallet ?? MULO_DEMO_WALLETS.alice,
      }));
      setData({
        status: "ready",
        trades,
        available: true,
        source: "demo",
      });
      notifyNewTrade(trades);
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
        notifyNewTrade(json.data.trades);
      } else {
        setData({ ...INITIAL, status: "unavailable" });
      }
    } catch (err) {
      console.error("Trades error:", err);
      setData({ ...INITIAL, status: "error", error: "Failed to load trades." });
    }
  }, [notifyNewTrade]);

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