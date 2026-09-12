"use client";

import { useCallback, useEffect, useState } from "react";
import type { Holder } from "@/types";
import { DEMO_MODE } from "@/lib/constants";
import { demoHolders } from "@/lib/demo";

export interface HoldersResult {
  status: "loading" | "ready" | "error" | "unavailable";
  holders: Holder[];
  holderCount: number | null;
  externalHolders: number | null;
  totalNonZero: number | null;
  error?: string;
}

const INITIAL: HoldersResult = {
  status: "loading",
  holders: [],
  holderCount: null,
  externalHolders: null,
  totalNonZero: null,
};

export function useHolders(refreshMs = 60_000) {
  const [data, setData] = useState<HoldersResult>(INITIAL);

  const load = useCallback(async () => {
    if (DEMO_MODE) {
      setData(demoHolders());
      return;
    }
    try {
      const res = await fetch("/api/mulocoin/holders", { cache: "no-store" });
      const json = (await res.json().catch(() => null)) as {
        success?: boolean;
        data?: HoldersResult;
      } | null;
      if (json?.success && json?.data) {
        setData(json.data);
      } else {
        setData({
          ...INITIAL,
          status: "unavailable",
          error: "Holder data unavailable.",
        });
      }
    } catch (err) {
      console.error("Holders error:", err);
      setData({ ...INITIAL, status: "error", error: "Failed to load holders." });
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