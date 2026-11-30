"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import type { DataStatus } from "@/types";
import { sharedGet } from "@/lib/http/shared-get";

const REFRESH_MS = 30_000;

export interface Prices {
  solUsd: number | null;
  muloUsd: number | null;
  status: DataStatus;
  updatedAt: number | null;
}

interface PriceContextValue {
  prices: Prices;
  refresh: () => void;
}

const PriceContext = createContext<PriceContextValue | null>(null);

const INITIAL: Prices = {
  solUsd: null,
  muloUsd: null,
  status: "loading",
  updatedAt: null,
};

export function usdFromSol(amountSol: number | null | undefined, solUsd: number | null): number | null {
  if (amountSol === null || amountSol === undefined || solUsd === null) return null;
  return amountSol * solUsd;
}

export function usdFromMulo(amountMulo: number | null | undefined, muloUsd: number | null): number | null {
  if (amountMulo === null || amountMulo === undefined || muloUsd === null) return null;
  return amountMulo * muloUsd;
}

export function PriceProvider({ children }: { children: ReactNode }) {
  const [prices, setPrices] = useState<Prices>(INITIAL);
  const [refreshKey, setRefreshKey] = useState(0);

  useEffect(() => {
    let cancelled = false;
    let timer = 0;
    let interval = 0;

    async function sync() {
      try {
        const res = await sharedGet("/api/market");
        if (!res.ok) {
          if (!cancelled) setPrices((p) => ({ ...p, status: "unavailable" }));
          return;
        }
        const json = (await res.json()) as {
          success?: boolean;
          data?: {
            status?: string;
            market?: {
              priceUsd?: number | null;
              priceSol?: number | null;
            } | null;
            updatedAt?: number;
          };
        };
        if (cancelled) return;
        const market = json?.data?.market;
        const muloUsd = market?.priceUsd !== null && market?.priceUsd !== undefined && market.priceUsd > 0
          ? market.priceUsd
          : null;
        const priceSol = market?.priceSol !== null && market?.priceSol !== undefined && market.priceSol > 0
          ? market.priceSol
          : null;
        let solUsd: number | null = null;
        if (muloUsd !== null && priceSol !== null) {
          solUsd = muloUsd / priceSol;
        }
        setPrices({
          solUsd,
          muloUsd,
          status: muloUsd !== null || solUsd !== null ? "ready" : "unavailable",
          updatedAt: json.data?.updatedAt ?? Date.now(),
        });
      } catch (err) {
        console.error("Fetching live prices failed:", err);
        if (!cancelled) setPrices((p) => ({ ...p, status: "error" }));
      }
    }

    timer = window.setTimeout(() => {
      void sync();
    }, 0);
    interval = window.setInterval(() => {
      void sync();
    }, REFRESH_MS);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      window.clearInterval(interval);
    };
  }, [refreshKey]);

  const refresh = useCallback(() => setRefreshKey((key) => key + 1), []);

  const value = useMemo<PriceContextValue>(
    () => ({
      prices,
      refresh,
    }),
    [prices, refresh]
  );

  return <PriceContext.Provider value={value}>{children}</PriceContext.Provider>;
}

export function usePrices(): PriceContextValue {
  const context = useContext(PriceContext);
  if (!context) {
    throw new Error("usePrices must be used within PriceProvider");
  }
  return context;
}