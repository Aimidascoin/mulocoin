"use client";

import { useCallback, useEffect, useState } from "react";
import type { AntiRugScore } from "@/types";
import { computeAntiRugScore } from "@/lib/anti-rug";
import { CREATOR_WALLET } from "@/lib/constants";
import { demoAntiRug } from "@/lib/demo";
import { DEMO_MODE } from "@/lib/constants";
import { useTokenMetadata } from "@/hooks/useTokenMetadata";
import { useHolders } from "@/hooks/useHolders";
import { useTradingIntegration } from "@/hooks/useTradingIntegration";

export function useAntiRug() {
  const { data: metadata } = useTokenMetadata();
  const { data: holdersData } = useHolders();
  const { config: integration } = useTradingIntegration();
  const [score, setScore] = useState<AntiRugScore | null>(null);
  const [status, setStatus] = useState<
    "loading" | "ready" | "error" | "unavailable"
  >("loading");

  const compute = useCallback(() => {
    if (DEMO_MODE) {
      setScore(demoAntiRug());
      setStatus("ready");
      return;
    }
    const mintAuthority = metadata.mintAuthority ?? null;
    const freezeAuthority = metadata.freezeAuthority ?? null;
    const topHolderSupplyPct =
      holdersData.status === "ready" && holdersData.holders.length > 0
        ? holdersData.holders[0].supplyPct
        : null;
    if (metadata.status === "loading" || holdersData.status === "loading") {
      return;
    }
    setScore(
      computeAntiRugScore({
        mintAuthority,
        freezeAuthority,
        creatorWallet: CREATOR_WALLET,
        integrationConfigured: integration?.configured ?? false,
        topHolderSupplyPct,
        holderCount: holdersData.holderCount,
      })
    );
    setStatus("ready");
  }, [metadata, holdersData, integration]);

  useEffect(() => {
    const id = setTimeout(compute, 0);
    return () => clearTimeout(id);
  }, [compute]);

  return {
    score,
    status: status as "ready" | "unavailable",
    reload: compute,
  };
}