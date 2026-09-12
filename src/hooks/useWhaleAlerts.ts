"use client";

import { useEffect, useRef, useState } from "react";
import type { WhaleAlert } from "@/types";
import { DEMO_MODE, WHALE_THRESHOLD_MULO } from "@/lib/constants";
import { demoWhaleAlerts } from "@/lib/demo";
import { useHolders } from "@/hooks/useHolders";

export function useWhaleAlerts(refreshMs = 60_000) {
  const { data: holdersData } = useHolders(refreshMs);
  const baseline = useRef<Map<string, number>>(new Map());
  const [alerts, setAlerts] = useState<WhaleAlert[]>([]);
  const [status, setStatus] = useState<
    "loading" | "ready" | "error" | "unavailable"
  >("loading");
  const [source, setSource] = useState<"demo" | "onchain">("onchain");

  useEffect(() => {
    const id = setTimeout(() => {
      if (DEMO_MODE) {
        setAlerts(demoWhaleAlerts());
        setStatus("ready");
        setSource("demo");
        return;
      }
      setSource("onchain");
      if (holdersData.status === "loading") return;

      if (holdersData.status !== "ready" || holdersData.holders.length === 0) {
        setStatus(holdersData.status === "error" ? "error" : "unavailable");
        return;
      }

      const detected: WhaleAlert[] = [];
      for (const holder of holdersData.holders) {
        const prev = baseline.current.get(holder.owner);
        if (prev !== undefined) {
          const increase = holder.balanceMulo - prev;
          if (increase >= WHALE_THRESHOLD_MULO) {
            detected.push({
              id: `${holder.owner}-${Date.now()}`,
              wallet: holder.owner,
              amountMulo: increase,
              valueSol: null,
              side: "transfer",
              time: Date.now(),
            });
          }
        }
        baseline.current.set(holder.owner, holder.balanceMulo);
      }

      setAlerts((prev) => [...detected.reverse(), ...prev].slice(0, 12));
      setStatus("ready");
    }, 0);
    return () => clearTimeout(id);
  }, [holdersData]);

  return {
    alerts,
    status: status as "ready" | "unavailable",
    thresholdMulo: WHALE_THRESHOLD_MULO,
    source,
  };
}