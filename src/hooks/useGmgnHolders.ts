"use client";

import { useCallback, useEffect, useState } from "react";
import type { GmgnHoldersSnapshot } from "@/services/gmgn/holders";
import { sharedGet } from "@/lib/http/shared-get";

export interface GmgnHoldersData {
  status: "ready" | "unavailable";
  snapshot: GmgnHoldersSnapshot | null;
}

export interface UseGmgnHoldersResult {
  data: GmgnHoldersData;
  reload: () => void;
}

const STARTUP: GmgnHoldersData = { status: "unavailable", snapshot: null };

export function useGmgnHolders(refreshMs = 90_000): UseGmgnHoldersResult {
  const [data, setData] = useState<GmgnHoldersData>(STARTUP);

  const load = useCallback(async () => {
    try {
      const res = await sharedGet("/api/mulocoin/gmgn-holders");
      const json = (await res.json().catch(() => null)) as {
        success?: boolean;
        data?: GmgnHoldersSnapshot;
      } | null;
      if (json?.success && json?.data) {
        setData({ status: "ready", snapshot: json.data });
      } else {
        setData({ status: "unavailable", snapshot: null });
      }
    } catch (err) {
      console.error("GMGN holders error:", err);
      setData({ status: "unavailable", snapshot: null });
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