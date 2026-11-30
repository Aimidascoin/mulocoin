/**
 * Optional webhook alerting. No new dependencies: any Slack/Discord-compatible
 * incoming webhook URL works. Missing configuration is a silent no-op, so the
 * app behaves exactly as before until an operator sets the variable.
 */

import { assertServerOnly } from "@/lib/server-safe";
import { createAlertDeduplicator } from "./alert-dedupe";

assertServerOnly();

const shouldSend = createAlertDeduplicator();

export type AlertSeverity = "critical" | "warning" | "info";

export interface OpsAlert {
  severity: AlertSeverity;
  title: string;
  detail?: string;
  dedupeKey?: string;
}

export function alertsConfigured(): boolean {
  return Boolean(process.env.OPS_ALERT_WEBHOOK_URL?.trim());
}

export async function sendOpsAlert(alert: OpsAlert): Promise<boolean> {
  const url = process.env.OPS_ALERT_WEBHOOK_URL?.trim();
  if (!url) return false;
  const key = alert.dedupeKey ?? `${alert.severity}:${alert.title}`;
  if (!shouldSend(key)) return false;

  const emoji =
    alert.severity === "critical" ? "🚨" : alert.severity === "warning" ? "⚠️" : "ℹ️";
  const text = [emoji, `*${alert.title}*`, alert.detail].filter(Boolean).join(" — ");

  try {
    const response = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text }),
      cache: "no-store",
      signal: AbortSignal.timeout(5_000),
    });
    return response.ok;
  } catch {
    // Alert delivery must never break the request path.
    return false;
  }
}
