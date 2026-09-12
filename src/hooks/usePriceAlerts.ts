"use client";

import { useCallback, useEffect, useState } from "react";
import type { PriceAlert } from "@/types";

const STORAGE_KEY = "mulocoin.price-alerts.v1";

function loadAlerts(): PriceAlert[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as PriceAlert[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function usePriceAlerts() {
  const [alerts, setAlerts] = useState<PriceAlert[]>([]);

  useEffect(() => {
    const id = setTimeout(() => setAlerts(loadAlerts()), 0);
    return () => clearTimeout(id);
  }, []);

  const persist = useCallback((next: PriceAlert[]) => {
    setAlerts(next);
    if (typeof window !== "undefined") {
      try {
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      } catch {
        /* storage unavailable */
      }
    }
  }, []);

  const addAlert = useCallback(
    (alert: Omit<PriceAlert, "id" | "createdAt">) => {
      const item: PriceAlert = {
        ...alert,
        id: Math.random().toString(36).slice(2),
        createdAt: Date.now(),
      };
      persist([...alerts, item]);
      return item;
    },
    [alerts, persist]
  );

  const removeAlert = useCallback(
    (id: string) => {
      persist(alerts.filter((a) => a.id !== id));
    },
    [alerts, persist]
  );

  return { alerts, addAlert, removeAlert };
}