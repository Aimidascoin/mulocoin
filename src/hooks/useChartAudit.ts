"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useToast } from "@/components/ui/toast";
import {
  appendAlertHistory,
  clearAlertHistory,
  diffAlerts,
  loadAlertHistory,
  notifyBrowser,
  type AlertTransition,
} from "@/lib/chart-audit/alerts";
import {
  evaluateChartAudit,
  type AuditAlert,
  type AuditCandlesInput,
  type AuditInput,
  type AuditMarketInput,
  type AuditPositionInput,
  type ChartAudit,
} from "@/lib/chart-audit/audit";
import { getChartTelemetry } from "@/lib/chart-audit/telemetry";

export const CHART_AUDIT_INTERVAL_MS = 3_000;

interface AuditApiPayload {
  checkedAt: number;
  demoMode: boolean;
  market: AuditMarketInput | null;
  candles: AuditCandlesInput | null;
  positions: AuditPositionInput | null;
}

export interface UseChartAuditResult {
  audit: ChartAudit | null;
  alerts: AuditAlert[];
  history: AuditAlert[];
  loading: boolean;
  error: string | null;
  refresh: () => void;
  enableNotifications: () => Promise<void>;
  clearHistory: () => void;
}

/**
 * The in-app chart-accuracy agent. Takes a fresh, independent read of every
 * chart data source every 3 seconds, grades it, and raises data-integrity
 * alerts only when an alert state is first entered — never on every poll.
 */
export function useChartAudit(options: {
  wallet?: string | null;
  network?: "mainnet-beta" | "devnet";
  enabled?: boolean;
} = {}): UseChartAuditResult {
  const { wallet, network = "mainnet-beta", enabled = true } = options;
  const { notify } = useToast();

  const [audit, setAudit] = useState<ChartAudit | null>(null);
  const [alerts, setAlerts] = useState<AuditAlert[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [history, setHistory] = useState<AuditAlert[]>([]);

  const activeAlertsRef = useRef<AuditAlert[]>([]);
  const inFlightRef = useRef(false);
  const mountedRef = useRef(true);

  // Volatile inputs live in refs that are synced from an effect (never during
  // render). This keeps `run` referentially stable so the polling effect stays
  // mounted for the life of the component — a re-subscribing effect used to
  // abort its own in-flight read on every 3s tick and starve the auditor.
  const optionsRef = useRef({ wallet, network, enabled });
  useEffect(() => {
    optionsRef.current = { wallet, network, enabled };
  }, [wallet, network, enabled]);

  const notifyRef = useRef(notify);
  useEffect(() => {
    notifyRef.current = notify;
  }, [notify]);

  useEffect(() => {
    const id = setTimeout(() => setHistory(loadAlertHistory()), 0);
    return () => clearTimeout(id);
  }, []);

  const applyTransition = useCallback((transition: AlertTransition) => {
    for (const alert of transition.entered) {
      notifyRef.current({
        title: alert.title,
        message: alert.message,
        variant: alert.severity === "critical" ? "error" : "warning",
      });
      notifyBrowser(alert);
    }
    if (transition.entered.length) {
      setHistory(appendAlertHistory(transition.entered));
    }
  }, []);

  const run = useCallback(async () => {
    const { wallet, network, enabled } = optionsRef.current;
    if (!enabled) return;
    if (typeof document !== "undefined" && document.hidden) return;
    // A fresh read can take longer than the 3s poll. Never start a second
    // read while one is in flight — that also prevents request pile-ups under
    // slow RPC conditions.
    if (inFlightRef.current) return;
    inFlightRef.current = true;

    const telemetry = getChartTelemetry();
    const params = new URLSearchParams();
    if (wallet) params.set("wallet", wallet);
    params.set("network", network);
    params.set("interval", telemetry.candle?.interval ?? "1m");
    const stake = (telemetry.staking?.nativePubkeys ?? []).slice(0, 20).join(",");
    if (stake) params.set("stake", stake);

    try {
      const res = await fetch(`/api/chart-audit?${params.toString()}`, {
        cache: "no-store",
      });
      const json = (await res.json().catch(() => null)) as {
        success?: boolean;
        data?: AuditApiPayload;
      } | null;
      if (!res.ok || !json?.success || !json.data) {
        throw new Error("Chart audit read failed.");
      }
      if (!mountedRef.current) return;

      const payload = json.data;
      const input: AuditInput = {
        checkedAt: Date.now(),
        demoMode: payload.demoMode,
        market: payload.market,
        candles: payload.candles,
        positions: payload.positions,
        telemetry: getChartTelemetry(),
      };
      const next = evaluateChartAudit(input);
      const transition = diffAlerts(activeAlertsRef.current, next.alerts);
      activeAlertsRef.current = next.alerts;
      setAudit(next);
      setAlerts(next.alerts);
      setError(null);
      applyTransition(transition);
    } catch (err) {
      if (!mountedRef.current) return;
      setError(err instanceof Error ? err.message : "Chart audit unavailable.");
    } finally {
      inFlightRef.current = false;
      if (mountedRef.current) setLoading(false);
    }
  }, [applyTransition]);

  useEffect(() => {
    mountedRef.current = true;
    // Defer the first read so a poll never sets state synchronously inside an
    // effect (which would trigger cascading renders).
    const first = window.setTimeout(() => void run(), 0);
    const interval = window.setInterval(() => void run(), CHART_AUDIT_INTERVAL_MS);
    const onVisible = () => {
      if (document.visibilityState === "visible") void run();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      mountedRef.current = false;
      window.clearTimeout(first);
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", onVisible);
      // Deliberately do NOT abort an in-flight fetch here. A re-render or
      // StrictMode remount would otherwise cancel a healthy read before it
      // completes and leave the card stuck at "Checking…". State updates are
      // already guarded by mountedRef, so a late response is harmless.
    };
  }, [run]);

  const enableNotifications = useCallback(async () => {
    if (typeof window === "undefined" || !("Notification" in window)) return;
    if (Notification.permission === "default") {
      try {
        await Notification.requestPermission();
      } catch {
        /* permission prompt unavailable */
      }
    }
  }, []);

  const clearHistory = useCallback(() => {
    clearAlertHistory();
    setHistory([]);
  }, []);

  return {
    audit,
    alerts,
    history,
    loading,
    error,
    refresh: () => void run(),
    enableNotifications,
    clearHistory,
  };
}
