"use client";

import { useCallback, useEffect, useState } from "react";
import type { DataStatus } from "@/types";
import { DEMO_MODE } from "@/lib/constants";

export interface SupplyData {
  totalSupply: number;
  circulatingSupply: number;
  lockedInCurve: number;
  burned: number;
  symbol: string;
  mint: string;
}

export interface SupplyResult {
  status: DataStatus;
  data: SupplyData | null;
  error?: string;
}

const INITIAL: SupplyResult = { status: "loading", data: null };

export function useSupply(refreshMs = 60_000) {
  const [state, setState] = useState<SupplyResult>(INITIAL);

  const load = useCallback(async () => {
    if (DEMO_MODE) {
      setState({ status: "unavailable", data: null });
      return;
    }
    try {
      const res = await fetch("/api/mulocoin/supply", { cache: "no-store" });
      const json = (await res.json().catch(() => null)) as {
        total_supply?: number;
        circulating_supply?: number;
        burned?: number;
        symbol?: string;
        mint?: string;
      } | null;
      if (json && typeof json.total_supply === "number") {
        const totalSupply = json.total_supply;
        const circulatingSupply = json.circulating_supply ?? totalSupply;
        setState({
          status: "ready",
          data: {
            totalSupply,
            circulatingSupply,
            lockedInCurve: Math.max(0, totalSupply - circulatingSupply),
            burned: json.burned ?? 0,
            symbol: json.symbol ?? "MULO",
            mint: json.mint ?? "",
          },
        });
      } else {
        setState({
          status: "unavailable",
          data: null,
          error: "Supply data unavailable.",
        });
      }
    } catch (err) {
      console.error("Supply error:", err);
      setState({
        status: "error",
        data: null,
        error: "Failed to load supply data.",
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

  return { ...state, reload: load };
}
