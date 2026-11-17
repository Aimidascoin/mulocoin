"use client";

import { alertKey, type AuditAlert } from "./audit";

const HISTORY_KEY = "mulocoin.chart-audit.alerts.v1";
const HISTORY_LIMIT = 20;

export interface AlertTransition {
  /** Alerts that just became active — these should notify the user once. */
  entered: AuditAlert[];
  /** Alerts that are no longer active — useful for "resolved" messaging. */
  exited: AuditAlert[];
}

/**
 * Compare consecutive auditor snapshots. Notifications must fire only when an
 * alert *enters*, otherwise a 3-second poll would spam the user every 3 seconds.
 */
export function diffAlerts(
  previous: AuditAlert[],
  current: AuditAlert[]
): AlertTransition {
  const prevKeys = new Set(previous.map(alertKey));
  const currKeys = new Set(current.map(alertKey));
  return {
    entered: current.filter((a) => !prevKeys.has(alertKey(a))),
    exited: previous.filter((a) => !currKeys.has(alertKey(a))),
  };
}

export function loadAlertHistory(): AuditAlert[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(HISTORY_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as AuditAlert[];
    return Array.isArray(parsed) ? parsed.slice(0, HISTORY_LIMIT) : [];
  } catch {
    return [];
  }
}

export function appendAlertHistory(alerts: AuditAlert[]): AuditAlert[] {
  if (typeof window === "undefined" || alerts.length === 0) return loadAlertHistory();
  const next = [...alerts, ...loadAlertHistory()].slice(0, HISTORY_LIMIT);
  try {
    window.localStorage.setItem(HISTORY_KEY, JSON.stringify(next));
  } catch {
    /* storage unavailable — history is best effort */
  }
  return next;
}

export function clearAlertHistory(): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(HISTORY_KEY);
  } catch {
    /* storage unavailable */
  }
}

/** Best-effort browser notification. Never blocks, never throws. */
export function notifyBrowser(alert: AuditAlert): boolean {
  if (typeof window === "undefined") return false;
  if (!("Notification" in window)) return false;
  if (Notification.permission !== "granted") return false;
  try {
    new Notification(alert.title, {
      body: alert.message,
      tag: `chart-audit:${alertKey(alert)}`,
    });
    return true;
  } catch {
    return false;
  }
}
