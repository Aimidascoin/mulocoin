"use client";

import { useCallback, useEffect, useState } from "react";
import type { TokenMetadata } from "@/types";
import { MULOCOIN } from "@/lib/mulocoin";
import { sharedGet } from "@/lib/http/shared-get";

const LOADING: TokenMetadata = {
  status: "loading",
  name: MULOCOIN.name,
  symbol: MULOCOIN.symbol,
  mint: MULOCOIN.mint,
  decimals: MULOCOIN.decimals,
  supply: MULOCOIN.totalSupply,
};

export function useTokenMetadata() {
  const [data, setData] = useState<TokenMetadata>(LOADING);

  const load = useCallback(async () => {
    try {
      const res = await sharedGet("/api/mulocoin");
      const json = (await res.json().catch(() => null)) as {
        success?: boolean;
        data?: TokenMetadata;
        error?: string;
      } | null;
      if (json?.success && json?.data) {
        setData(json.data);
      } else {
        setData({
          ...LOADING,
          status: "unavailable",
          error: json?.error ?? "Metadata unavailable.",
        });
      }
    } catch (err) {
      console.error("Token metadata error:", err);
      setData({
        ...LOADING,
        status: "error",
        error: "Failed to load token metadata.",
      });
    }
  }, []);

  useEffect(() => {
    const id = setTimeout(load, 0);
    return () => clearTimeout(id);
  }, [load]);

  return { data, reload: load };
}