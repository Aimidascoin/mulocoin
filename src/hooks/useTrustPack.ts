"use client";

import { useCallback, useEffect, useState } from "react";
import type { TrustPack } from "@/types";
import { DEMO_MODE } from "@/lib/constants";

export interface TrustPackResult {
  status: "loading" | "ready" | "error" | "unavailable";
  data: TrustPack | null;
  error?: string;
}

const INITIAL: TrustPackResult = { status: "loading", data: null };

export function useTrustPack(refreshMs = 60_000) {
  const [state, setState] = useState<TrustPackResult>(INITIAL);

  const load = useCallback(async () => {
    if (DEMO_MODE) {
      setState({ status: "unavailable", data: null });
      return;
    }
    try {
      const res = await fetch("/api/mulocoin/trust", { cache: "no-store" });
      const json = (await res.json().catch(() => null)) as {
        success?: boolean;
        data?: TrustPack;
      } | null;
      if (json?.success && json?.data) {
        setState({ status: "ready", data: json.data });
      } else {
        setState({
          status: "unavailable",
          data: null,
          error: "Trust data unavailable.",
        });
      }
    } catch (err) {
      console.error("Trust pack error:", err);
      setState({
        status: "error",
        data: null,
        error: "Failed to load trust data.",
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