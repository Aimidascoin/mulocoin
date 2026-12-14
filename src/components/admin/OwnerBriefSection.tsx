"use client";

import { useState } from "react";
import { GlassCard } from "@/components/ui/GlassCard";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import { SectionHeading } from "@/components/ui/SectionHeading";
import { formatNumber } from "@/lib/formatting";
import { MAX_PLAUSIBLE_DELTA_PCT } from "@/lib/intelligence/divergence";
import type { SourceDivergenceStats } from "@/lib/intelligence/divergence";
import type { CostTrend, RunCostStats } from "@/lib/intelligence/run-cost";
import type { RewardsReconciliation } from "@/lib/rewards/reconcile";

interface Credentials {
  address: string;
  nonce: string;
  signature: string;
}

interface FunnelSummaryView {
  pageViews: number;
  totals: Record<string, number>;
  hasReferral: number;
  topPages: Array<{ path: string; views: number }>;
  rates: {
    walletConnectPerPageView: number | null;
    tradeIntentPerPageView: number | null;
    stakeIntentPerPageView: number | null;
    stakeConfirmedPerPageView: number | null;
  };
  previous: { pageViewChangePct: number | null };
}

interface BriefData {
  generatedAt: number;
  methodology: string;
  health: { tradingEnabled: boolean };
  counts: { critical: number; warning: number; info: number };
  anomalies: Array<{ severity: string; code: string; title: string; detail: string; action: string }>;
  recommendations: string[];
  funnel7d: FunnelSummaryView;
  funnel30d: FunnelSummaryView;
  rewards: {
    configured: boolean;
    poolUsedToday: number | null;
    poolCap: number;
    totalIssuedPoints: number | null;
    outstandingMulo: number | null;
    pendingRedemptions: number | null;
    pendingLiabilityMulo: number | null;
    treasuryMulo: number | null;
    treasurySol: number | null;
    reconciliation: RewardsReconciliation;
  };
  curveProgressPct: number | null;
  intelligence: {
    snapshots: number;
    validatorsTracked: number;
    alerts: number;
    lastRun: number | null;
    runs: number;
    storePath: string;
    sourceDivergence: SourceDivergenceStats | null;
    latestRunCost: RunCostStats | null;
    runCostTrend: CostTrend | null;
    storeReadBytes: number | null;
    storeWriteBytes: number | null;
  } | null;
  ops: { durableStore: boolean; redisConfigured: boolean; alertsConfigured: boolean; cronSecretConfigured: boolean };
  fees: { stakingDepositFeeBps: number; tradingPartnerFeeRatioConfigured: boolean };
  narrative: string | null;
}

function severityVariant(severity: string): "red" | "amber" | "gray" {
  if (severity === "critical") return "red";
  if (severity === "warning") return "amber";
  return "gray";
}

function pct(rate: number | null): string {
  return rate === null ? "—" : `${(rate * 100).toFixed(1)}%`;
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="p-3 rounded-lg bg-black/30 border border-white/5">
      <p className="muted-text text-[0.65rem] uppercase tracking-widest mb-1">{label}</p>
      <p className="text-sm font-semibold text-foreground tabular-nums">{value}</p>
    </div>
  );
}

function CheckRow({ label, ok, detail }: { label: string; ok: boolean; detail?: string }) {
  return (
    <div className="flex items-center justify-between py-2 border-b border-white/5 last:border-0">
      <span className="text-sm font-medium text-foreground">{label}</span>
      <span className="flex items-center gap-2">
        {detail && <span className="muted-text text-xs">{detail}</span>}
        <Badge variant={ok ? "green" : "amber"}>{ok ? "OK" : "SETUP"}</Badge>
      </span>
    </div>
  );
}

export function OwnerBriefSection({ credentials }: { credentials: Credentials | null }) {
  const [data, setData] = useState<BriefData | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function load() {
    if (!credentials) return;
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/admin/brief", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(credentials),
      });
      const json = await res.json().catch(() => null);
      if (!json?.success) {
        setError(json?.error ?? `Request failed (${res.status}).`);
        return;
      }
      setData(json.data as BriefData);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Request failed");
    } finally {
      setLoading(false);
    }
  }

  const f = data?.funnel7d;
  const change = f?.previous.pageViewChangePct;
  const divergence = data?.intelligence?.sourceDivergence ?? null;
  // Mirror the detector: an impossible delta (>100pt) means the persisted
  // measurement was unit-corrupted (pre-fix bps run) — treat as unmeasured,
  // not as divergence, until the next run supersedes it.
  const divergenceStale =
    divergence !== null && divergence.maxDeltaPct > MAX_PLAUSIBLE_DELTA_PCT;
  const divergenceOk =
    !divergence ||
    divergenceStale ||
    divergence.compared < 50 ||
    divergence.rate <= 0.05;
  const runCost = data?.intelligence?.latestRunCost ?? null;

  return (
    <GlassCard>
      <div className="flex items-center justify-between mb-4">
        <SectionHeading title="Owner Daily Brief — Backend Intelligence" />
        {data && (
          <Badge variant={data.counts.critical > 0 ? "red" : data.counts.warning > 0 ? "amber" : "green"}>
            {data.counts.critical} critical · {data.counts.warning} warning · {data.counts.info} info
          </Badge>
        )}
      </div>
      <p className="muted-text text-xs mb-4 leading-relaxed">
        Invisible to visitors. Deterministic OWNER-BRIEF-1.0 engine over live health, funnel,
        rewards and store evidence. It recommends — you approve. Missing data shows as
        unavailable, never as zero.
      </p>
      <Button variant="gold" size="sm" disabled={!credentials || loading} onClick={() => void load()} className="w-full mb-4">
        {loading ? "Generating brief…" : data ? "Refresh brief" : "Generate owner brief"}
      </Button>
      {error && <p className="text-xs text-red-400 mb-4">{error}</p>}

      {data && (
        <div className="space-y-5">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <Stat label="Trading" value={data.health.tradingEnabled ? "Enabled ✓" : "Disabled ✗"} />
            <Stat
              label="Page views (7d)"
              value={`${formatNumber(f?.pageViews ?? 0, 0)}${change !== null && change !== undefined ? ` (${change > 0 ? "+" : ""}${change}%)` : ""}`}
            />
            <Stat label="Wallet connects (7d)" value={formatNumber(f?.totals.wallet_connect ?? 0, 0)} />
            <Stat label="Stake confirmed (7d)" value={formatNumber(f?.totals.stake_confirmed ?? 0, 0)} />
            <Stat label="Connect rate" value={pct(f?.rates.walletConnectPerPageView ?? null)} />
            <Stat label="Trade intent" value={pct(f?.rates.tradeIntentPerPageView ?? null)} />
            <Stat
              label="Rewards outstanding"
              value={
                data.rewards.configured && data.rewards.outstandingMulo !== null
                  ? `~${formatNumber(Math.round(data.rewards.outstandingMulo), 0)} MULO`
                  : "Not configured"
              }
            />
            <Stat
              label="Curve progress"
              value={data.curveProgressPct === null ? "Unavailable" : `${data.curveProgressPct.toFixed(1)}%`}
            />
          </div>

          {data.narrative && (
            <div>
              <p className="muted-text text-[0.65rem] uppercase tracking-widest mb-2">Brief summary</p>
              <p className="text-xs text-foreground/85 leading-relaxed">{data.narrative}</p>
            </div>
          )}

          {f && f.topPages.length > 0 && (
            <div>
              <p className="muted-text text-[0.65rem] uppercase tracking-widest mb-2">Top pages (7d)</p>
              <div className="space-y-1">
                {f.topPages.map((page) => (
                  <div key={page.path} className="flex items-center justify-between text-xs py-1 border-b border-white/5 last:border-0">
                    <span className="font-mono text-foreground">{page.path}</span>
                    <span className="muted-text tabular-nums">{formatNumber(page.views, 0)}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div>
            <p className="muted-text text-[0.65rem] uppercase tracking-widest mb-2">Anomalies &amp; guards</p>
            {data.anomalies.length === 0 ? (
              <p className="text-xs text-emerald-400">No anomalies detected.</p>
            ) : (
              <div className="space-y-2">
                {data.anomalies.map((anomaly) => (
                  <div key={anomaly.code} className="p-3 rounded bg-black/30 border border-white/5">
                    <div className="flex items-center gap-2 mb-1">
                      <Badge variant={severityVariant(anomaly.severity)}>{anomaly.severity}</Badge>
                      <span className="text-xs font-bold text-foreground">{anomaly.title}</span>
                      <span className="font-mono text-[0.65rem] muted-text">{anomaly.code}</span>
                    </div>
                    <p className="text-xs text-foreground/80 leading-relaxed">{anomaly.detail}</p>
                    <p className="text-xs text-gold mt-1">→ {anomaly.action}</p>
                  </div>
                ))}
              </div>
            )}
          </div>

          {data.recommendations.length > 0 && (
            <div>
              <p className="muted-text text-[0.65rem] uppercase tracking-widest mb-2">Recommended next actions</p>
              <ul className="space-y-1.5">
                {data.recommendations.map((rec, i) => (
                  <li key={i} className="text-xs text-foreground/85 leading-relaxed">· {rec}</li>
                ))}
              </ul>
            </div>
          )}

          <div>
            <p className="muted-text text-[0.65rem] uppercase tracking-widest mb-2">Backend setup checklist</p>
            <CheckRow label="Durable storage (Redis)" ok={data.ops.durableStore} detail={data.intelligence?.storePath} />
            <CheckRow label="Ops webhook alerts" ok={data.ops.alertsConfigured} />
            <CheckRow label="Daily cron secret" ok={data.ops.cronSecretConfigured} />
            <CheckRow
              label="Rewards ledger"
              ok={data.rewards.configured}
              detail={
                data.rewards.configured
                  ? `pool ${data.rewards.poolUsedToday ?? "—"}/${data.rewards.poolCap} today · ${data.rewards.pendingRedemptions ?? 0} pending`
                  : "Upstash lights this up"
              }
            />
            <CheckRow
              label="Validator monitoring"
              ok={data.intelligence !== null && data.intelligence.lastRun !== null}
              detail={
                data.intelligence
                  ? `${formatNumber(data.intelligence.validatorsTracked, 0)} validators · ${formatNumber(data.intelligence.runs, 0)} runs`
                  : "Store unreadable"
              }
            />
            {data.rewards.configured && (
              <CheckRow
                label="Rewards reconciler"
                ok={data.rewards.reconciliation?.status === "ok"}
                detail={
                  data.rewards.reconciliation?.status === "drift"
                    ? (data.rewards.reconciliation.drift[0] ?? "drift detected")
                    : data.rewards.reconciliation?.status === "ok"
                      ? "ledger invariants hold"
                      : "unavailable"
                }
              />
            )}
            <CheckRow
              label="Source divergence (RPC vs StakeWiz)"
              ok={divergenceOk}
              detail={
                divergenceStale
                  ? "stale pre-fix measurement (unit error) — superseded next run"
                  : divergence
                    ? `${divergence.divergent}/${divergence.compared} divergent (${(divergence.rate * 100).toFixed(1)}%) · coverage ${(divergence.coverage * 100).toFixed(0)}%`
                    : "not measured yet"
              }
            />
            <CheckRow
              label="Latest monitoring run cost"
              ok={runCost !== null}
              detail={
                runCost
                  ? `${formatNumber(runCost.durationMs, 0)}ms · ${runCost.rpcCalls} RPC · ${formatNumber(runCost.enrichmentBytes / 1024, 0)}KB enrichment${runCost.storeDocBytes ? ` · ${formatNumber(runCost.storeDocBytes / 1024, 0)}KB store` : ""}${data.intelligence?.runCostTrend?.medianDurationMs ? ` · median ${formatNumber(data.intelligence.runCostTrend.medianDurationMs, 0)}ms (${data.intelligence.runCostTrend.ratio?.toFixed(1) ?? "—"}x)` : ""}`
                  : "first measured run pending"
              }
            />
            <p className="muted-text text-xs mt-3">
              Staking deposit fee: {(data.fees.stakingDepositFeeBps / 100).toFixed(2)}% · Trading partner
              fee: {data.fees.tradingPartnerFeeRatioConfigured ? "configured" : "not configured"} · Referral
              landings (7d): {formatNumber(f?.totals.referral_landing ?? 0, 0)}
            </p>
            <p className="muted-text text-[0.65rem] mt-2">
              Generated {new Date(data.generatedAt).toISOString()} · {data.methodology}
            </p>
          </div>
        </div>
      )}
    </GlassCard>
  );
}
