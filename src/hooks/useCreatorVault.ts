"use client";

import { useCallback, useEffect, useState } from "react";
import type { CreatorVault } from "@/types";
import { MULOCOIN } from "@/lib/mulocoin";
import { sharedGet } from "@/lib/http/shared-get";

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
    try {
      const res = await sharedGet("/api/mulocoin/creator-vault");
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