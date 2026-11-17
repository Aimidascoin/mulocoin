"use client";

import { useState } from "react";
import { GlassCard } from "@/components/ui/GlassCard";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { useChartAudit } from "@/hooks/useChartAudit";
import { formatRelativeTime } from "@/lib/formatting";
import type { AuditSeverity } from "@/lib/chart-audit/audit";

const SEVERITY_COLOR: Record<AuditSeverity, string> = {
  ok: "text-emerald-400",
  warning: "text-amber-400",
  critical: "text-red-400",
};

const SEVERITY_MARK: Record<AuditSeverity, string> = {
  ok: "✓",
  warning: "!",
  critical: "×",
};

/**
 * The visible face of the chart-accuracy agent. It reports provenance and
 * freshness for every chart on the page, and surfaces the data-integrity
 * alerts raised by the hook (stale / no live data / simulated / mismatch).
 */
export function ChartAuditCard({
  wallet = null,
  network = "mainnet-beta",
  compact = false,
}: {
  wallet?: string | null;
  network?: "mainnet-beta" | "devnet";
  compact?: boolean;
}) {
  const { audit, alerts, history, loading, error, refresh, enableNotifications, clearHistory } =
    useChartAudit({ wallet, network });
  const [notificationsRequested, setNotificationsRequested] = useState(false);

  const verdict = audit?.verdict ?? (error ? "critical" : "checking");
  const badgeVariant =
    verdict === "live" ? "green" : verdict === "degraded" ? "amber" : verdict === "critical" ? "red" : "gray";
  const badgeLabel =
    verdict === "live" ? "LIVE" : verdict === "degraded" ? "DEGRADED" : verdict === "critical" ? "CRITICAL" : "CHECKING";

  return (
    <GlassCard className="space-y-3" id="chart-audit">
      <div className="flex items-start justify-between gap-2 flex-wrap">
        <div>
          <div className="text-sm font-semibold text-foreground">Chart Accuracy Agent</div>
          <div className="text-xs muted-text">
            Verifies every chart uses live mainnet data — never simulation — and refreshes every 3 seconds.
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Badge variant={badgeVariant} pulse={verdict === "live"}>
            {badgeLabel}
          </Badge>
          <Button size="sm" variant="ghost" onClick={refresh} disabled={loading}>
            {loading ? "Checking…" : "Recheck"}
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-3 gap-2 text-[0.7rem]">
        <div className="rounded-lg border border-white/10 px-2 py-1.5">
          <div className="muted-text">Market source</div>
          <div className="font-semibold text-foreground uppercase">{audit?.sources.market ?? "—"}</div>
        </div>
        <div className="rounded-lg border border-white/10 px-2 py-1.5">
          <div className="muted-text">Candle source</div>
          <div className="font-semibold text-foreground uppercase">{audit?.sources.candles ?? "—"}</div>
        </div>
        <div className="rounded-lg border border-white/10 px-2 py-1.5">
          <div className="muted-text">Last verified</div>
          <div className="font-semibold text-foreground">
            {audit ? formatRelativeTime(audit.checkedAt) : "—"}
          </div>
        </div>
      </div>

      <div className="space-y-1">
        {audit?.checks.map((c) => (
          <div key={c.id} className="flex items-start gap-2 text-[0.7rem]">
            <span className={`font-bold ${SEVERITY_COLOR[c.severity]}`} aria-hidden>
              {SEVERITY_MARK[c.severity]}
            </span>
            <span className="font-semibold text-foreground/90 shrink-0">{c.label}</span>
            <span className="muted-text min-w-0">{c.detail}</span>
          </div>
        ))}
        {!audit && !error && (
          <div className="text-xs muted-text">Running first integrity check…</div>
        )}
        {error && (
          <div className="text-xs text-red-400">Integrity check unavailable: {error}</div>
        )}
      </div>

      {!compact && (
        <div className="rounded-xl border border-white/10 bg-white/[0.02] p-2.5 space-y-2">
          <div className="flex items-center justify-between">
            <div className="text-xs font-semibold text-foreground">Data-integrity alerts</div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  void enableNotifications();
                  setNotificationsRequested(true);
                }}
                className="text-[0.65rem] text-gold hover:underline"
              >
                {notificationsRequested ? "Notifications requested" : "Enable notifications"}
              </button>
              {history.length > 0 && (
                <button
                  type="button"
                  onClick={clearHistory}
                  className="text-[0.65rem] muted-text hover:underline"
                >
                  Clear
                </button>
              )}
            </div>
          </div>
          {alerts.length === 0 ? (
            <div className="text-[0.7rem] muted-text">No active integrity alerts. Charts are verified live.</div>
          ) : (
            <ul className="space-y-1">
              {alerts.map((a) => (
                <li key={`${a.id}:${a.kind}`} className="text-[0.7rem]">
                  <span className={a.severity === "critical" ? "text-red-400" : "text-amber-400"}>
                    {a.title}
                  </span>
                  <span className="muted-text"> — {a.message}</span>
                </li>
              ))}
            </ul>
          )}
          {history.length > 0 && (
            <div className="text-[0.6rem] muted-text border-t border-white/5 pt-1.5">
              Recent: {history.slice(0, 5).map((h) => h.title).join(" · ")}
            </div>
          )}
        </div>
      )}

      <div className="text-[0.6rem] muted-text italic">
        Independent server-side re-read, compared with what the charts draw. Demo mode, stale reads, empty feeds and
        chart/feed mismatches raise alerts. Non-custodial — the agent never signs or moves funds.
      </div>
    </GlassCard>
  );
}
