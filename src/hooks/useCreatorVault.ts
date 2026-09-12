"use client";

import { useCallback, useEffect, useState } from "react";
import type { CreatorVault } from "@/types";
import { MULOCOIN } from "@/lib/mulocoin";
import { DEMO_MODE } from "@/lib/constants";
import { demoCreatorVault } from "@/lib/demo";

const NOT_AVAILABLE: CreatorVault = {
  status: "unavailable",
  balanceSol: null,
  feeShare: MULOCOIN.creatorFeeShare,
  authorized: false,
  error: "Creator vault is not configured yet.",
};

export function useCreatorVault(refreshMs = 30_000) {
  const [data, setData] = useState<CreatorVault>({
    status: "loading",
    balanceSol: null,
    feeShare: MULOCOIN.creatorFeeShare,
    authorized: false,
  });

  const load = useCallback(async () => {
    if (DEMO_MODE) {
      setData({ ...demoCreatorVault(), source: "demo" });
      return;
    }
    try {
      const res = await fetch("/api/mulocoin/creator-vault", {
        cache: "no-store",
      });
      const json = (await res.json().catch(() => null)) as {
        success?: boolean;
        data?: CreatorVault;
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
        error: "Creator vault data temporarily unavailable.",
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