"use client";

import { useCallback, useEffect, useState } from "react";
import type { GmgnIntel } from "@/services/gmgn/intel-types";
import { sharedGet } from "@/lib/http/shared-get";

export interface GmgnIntelData {
  status: "ready" | "unavailable";
  intel: GmgnIntel | null;
}

export interface UseGmgnIntelResult {
  data: GmgnIntelData;
  reload: () => void;
}

const STARTUP: GmgnIntelData = { status: "unavailable", intel: null };

export function useGmgnIntel(refreshMs = 60_000): UseGmgnIntelResult {
  const [data, setData] = useState<GmgnIntelData>(STARTUP);

  const load = useCallback(async () => {
    try {
      const res = await sharedGet("/api/mulocoin/gmgn-intel");
      const json = (await res.json().catch(() => null)) as {
        success?: boolean;
        data?: GmgnIntel;
      } | null;
      if (json?.success && json?.data) {
        setData({ status: "ready", intel: json.data });
      } else {
        setData({ status: "unavailable", intel: null });
      }
    } catch (err) {
      console.error("GMGN intel error:", err);
      setData({ status: "unavailable", intel: null });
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