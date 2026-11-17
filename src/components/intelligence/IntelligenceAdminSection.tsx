"use client";

import { useCallback, useRef, useState } from "react";
import { useWallet } from "@solana/wallet-adapter-react";
import { useWalletConnection } from "@/hooks/useWalletConnection";
import { GlassCard } from "@/components/ui/GlassCard";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import { SectionHeading } from "@/components/ui/SectionHeading";
import { formatNumber, formatSolShort, shortenAddress } from "@/lib/formatting";

interface Breakdown {
  reliability: number;
  voting: number;
  rewards: number;
  commission: number;
  consistency: number;
  decentralisation: number;
  operational: number;
}

interface AdminIntelligenceData {
  summary: {
    monitored: number;
    analysed: number;
    eligible: number;
    ineligible: number;
    averageScore: number;
    historyCoverage: number;
    lastFetchedAt: number;
    source: string;
    stale: boolean;
    deteriorating: number;
    methodologyVersion: string | null;
    networkStakeLamports: number;
  };
  topValidators: Array<{
    votePubkey: string;
    name: string | null;
    commission: number;
    score: number;
    confidence: string;
    risk: string;
    netApyPct: number | null;
    breakdown: Breakdown;
  }>;
  rankings: Record<
    string,
    { votePubkey: string; name: string | null; value: number } | null
  >;
  monitoring: {
    snapshots: number;
    validatorsTracked: number;
    alerts: number;
    lastRun: number | null;
    runs: number;
    storePath: string;
    criticalAlerts: number;
    warningAlerts: number;
    sourceHealth: Array<{
      source: string;
      ok: boolean;
      at: number;
      message?: string;
    }>;
    recentAlerts: Array<{
      id: string;
      level: "CRITICAL" | "WARNING" | "INFORMATION";
      type: string;
      votePubkey: string;
      message: string;
      timestamp: number;
    }>;
  };
  recommendations: Array<{
    id: string;
    timestamp: number;
    profile: string;
    votePubkey: string;
    score: number;
    confidence: string;
    commission: number;
    netApyPct: number | null;
  }>;
  warnings: string[];
}

interface Credentials {
  address: string;
  nonce: string;
  signature: string;
}

const RANKING_LABELS: Record<string, string> = {
  best_overall: "Best overall",
  best_reliability: "Most reliable",
  best_net_rewards: "Best net rewards",
  best_zero_commission: "Best zero commission",
  best_consistency: "Best consistency",
  best_decentralisation: "Best decentralisation",
};

function levelVariant(level: string): "red" | "amber" | "gray" {
  if (level === "CRITICAL") return "red";
  if (level === "WARNING") return "amber";
  return "gray";
}

export function IntelligenceAdminSection() {
  const { walletState } = useWalletConnection();
  const { signMessage } = useWallet();

  const [data, setData] = useState<AdminIntelligenceData | null>(null);
  const [loading, setLoading] = useState(false);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const requestId = useRef(0);

  const authorize = useCallback(
    async (endpoint: string, method: "GET" | "POST"): Promise<Response> => {
      const address = walletState.publicKey;
      if (!address) throw new Error("Connect the creator wallet first.");
      if (!signMessage) throw new Error("This wallet cannot sign messages.");

      const nonceRes = await fetch("/api/admin/nonce", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ address }),
      });
      const nonceJson = await nonceRes.json().catch(() => null);
      if (!nonceJson?.success) {
        throw new Error(nonceJson?.error ?? "Could not obtain an admin challenge.");
      }
      const challenge = nonceJson.data as { nonce: string; message: string };

      const signatureBytes = await signMessage(
        new TextEncoder().encode(challenge.message)
      );
      const credentials: Credentials = {
        address,
        nonce: challenge.nonce,
        signature: btoa(String.fromCharCode(...new Uint8Array(signatureBytes))),
      };

      return fetch(endpoint, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(credentials),
      });
    },
    [signMessage, walletState.publicKey]
  );

  const load = useCallback(async () => {
    const id = ++requestId.current;
    setLoading(true);
    setError(null);
    setNotice(null);
    try {
      const res = await authorize("/api/ai/admin", "POST");
      const json = await res.json().catch(() => null);
      if (id !== requestId.current) return;
      if (!res.ok || !json?.success) {
        throw new Error(json?.error ?? `Admin intelligence request failed (${res.status}).`);
      }
      setData(json.data as AdminIntelligenceData);
    } catch (err) {
      if (id !== requestId.current) return;
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      if (id === requestId.current) setLoading(false);
    }
  }, [authorize]);

  const runMonitoring = useCallback(async () => {
    setRunning(true);
    setError(null);
    setNotice(null);
    try {
      const res = await authorize("/api/ai/monitor", "POST");
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.success) {
        throw new Error(json?.error ?? `Monitoring run failed (${res.status}).`);
      }
      const summary = json.data as {
        validators: number;
        snapshotsAdded: number;
        alerts: unknown[];
        source: string;
      };
      setNotice(
        `Monitoring run complete: ${summary.validators} validators analysed, ${summary.snapshotsAdded} snapshots stored, ${summary.alerts.length} alerts generated.`
      );
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setRunning(false);
    }
  }, [authorize, load]);

  const connected = Boolean(walletState.publicKey && signMessage);

  const summary = data?.summary;

  return (
    <GlassCard className="space-y-4">
      <SectionHeading title="SOLMINER AI — Validator Intelligence" />
      <p className="muted-text text-xs leading-relaxed">
        Live mainnet validator analysis, independent SOLMINER scores, historical
        snapshots, monitoring alerts and recommendation history. Every action is
        authenticated with the creator wallet and re-reads mainnet. The agent
        never signs or moves user stakes.
      </p>

      <div className="flex flex-wrap gap-2">
        <Button
          size="sm"
          variant="gold"
          onClick={load}
          disabled={!connected || loading}
        >
          {loading ? "Analysing…" : data ? "Refresh intelligence" : "Load intelligence dashboard"}
        </Button>
        <Button
          size="sm"
          variant="ghost"
          onClick={runMonitoring}
          disabled={!connected || running}
        >
          {running ? "Running monitoring…" : "Run monitoring now"}
        </Button>
      </div>

      {!connected && (
        <div className="text-xs text-amber-300">
          Connect the creator wallet to authenticate. Signing the challenge does not
          authorise any transaction.
        </div>
      )}
      {error && (
        <div className="rounded-xl border border-red-500/30 bg-red-500/5 p-3 text-xs text-red-300">
          {error}
        </div>
      )}
      {notice && (
        <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/5 p-3 text-xs text-emerald-300">
          {notice}
        </div>
      )}

      {summary && (
        <>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-sm">
            {[
              ["Validators analysed", formatNumber(summary.analysed, 0)],
              ["Eligible", formatNumber(summary.eligible, 0)],
              ["Ineligible", formatNumber(summary.ineligible, 0)],
              ["Average score", `${formatNumber(summary.averageScore, 1)}/100`],
              ["Network stake", `${formatSolShort(summary.networkStakeLamports / 1_000_000_000)} SOL`],
              ["History coverage", `${Math.round(summary.historyCoverage * 100)}%`],
              ["Deteriorating", formatNumber(summary.deteriorating, 0)],
              ["Data source", summary.source],
            ].map(([label, value]) => (
              <div
                key={label}
                className="rounded-xl border border-white/10 bg-white/[0.02] p-3"
              >
                <div className="text-[0.62rem] muted-text">{label}</div>
                <div className="font-semibold text-foreground break-all">{value}</div>
              </div>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2 text-[0.65rem] muted-text">
            <Badge variant="gold">{summary.methodologyVersion ?? "methodology unknown"}</Badge>
            <span>Last fetch {new Date(summary.lastFetchedAt).toLocaleString()}</span>
            {summary.stale && <Badge variant="amber">stale data</Badge>}
          </div>

          {/* Named rankings */}
          <div>
            <div className="text-[0.65rem] font-bold tracking-widest text-foreground/70 mb-2">
              NAMED RANKINGS
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
              {Object.entries(data.rankings).map(([key, row]) => (
                <div
                  key={key}
                  className="rounded-xl border border-white/10 bg-white/[0.02] p-2.5 text-xs"
                >
                  <div className="muted-text">{RANKING_LABELS[key] ?? key}</div>
                  <div className="font-semibold text-foreground">
                    {row
                      ? `${row.name || shortenAddress(row.votePubkey)} · ${formatNumber(
                          row.value,
                          1
                        )}`
                      : "No eligible validator"}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Top validators */}
          <div className="overflow-x-auto">
            <div className="text-[0.65rem] font-bold tracking-widest text-foreground/70 mb-2">
              TOP VALIDATORS BY SOLMINER SCORE
            </div>
            <table className="w-full text-xs">
              <thead className="text-left muted-text">
                <tr>
                  <th className="py-1 pr-2">Validator</th>
                  <th className="py-1 pr-2">Score</th>
                  <th className="py-1 pr-2">Conf.</th>
                  <th className="py-1 pr-2">Risk</th>
                  <th className="py-1 pr-2">Comm.</th>
                  <th className="py-1 pr-2">Net APY</th>
                  <th className="py-1">Breakdown (R/V/Re/C/Co/D/O)</th>
                </tr>
              </thead>
              <tbody>
                {data.topValidators.map((row) => (
                  <tr key={row.votePubkey} className="border-t border-white/5">
                    <td className="py-1.5 pr-2">
                      <div className="text-foreground">
                        {row.name || shortenAddress(row.votePubkey)}
                      </div>
                      <div className="font-mono text-[0.6rem] muted-text">
                        {shortenAddress(row.votePubkey, 6)}
                      </div>
                    </td>
                    <td className="py-1.5 pr-2 font-semibold text-gold">
                      {formatNumber(row.score, 1)}
                    </td>
                    <td className="py-1.5 pr-2">{row.confidence}</td>
                    <td className="py-1.5 pr-2">{row.risk}</td>
                    <td className="py-1.5 pr-2">{row.commission}%</td>
                    <td className="py-1.5 pr-2">
                      {row.netApyPct !== null ? `${formatNumber(row.netApyPct, 2)}%` : "--"}
                    </td>
                    <td className="py-1.5 font-mono text-[0.6rem] muted-text">
                      {[
                        row.breakdown.reliability,
                        row.breakdown.voting,
                        row.breakdown.rewards,
                        row.breakdown.commission,
                        row.breakdown.consistency,
                        row.breakdown.decentralisation,
                        row.breakdown.operational,
                      ]
                        .map((v) => formatNumber(v, 1))
                        .join(" / ")}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Monitoring */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div className="rounded-xl border border-white/10 bg-white/[0.02] p-3 text-xs space-y-1">
              <div className="font-semibold text-foreground">Monitoring service</div>
              <div className="muted-text">Runs: {data.monitoring.runs}</div>
              <div className="muted-text">
                Snapshots stored: {formatNumber(data.monitoring.snapshots, 0)}
              </div>
              <div className="muted-text">
                Validators tracked: {formatNumber(data.monitoring.validatorsTracked, 0)}
              </div>
              <div className="muted-text">
                Last run:{" "}
                {data.monitoring.lastRun
                  ? new Date(data.monitoring.lastRun).toLocaleString()
                  : "never"}
              </div>
              <div className="flex gap-1 pt-1">
                <Badge variant="red">{data.monitoring.criticalAlerts} critical</Badge>
                <Badge variant="amber">{data.monitoring.warningAlerts} warning</Badge>
              </div>
              <div className="muted-text pt-1">Store: {data.monitoring.storePath}</div>
            </div>
            <div className="rounded-xl border border-white/10 bg-white/[0.02] p-3 text-xs space-y-1">
              <div className="font-semibold text-foreground">Data source health</div>
              {data.monitoring.sourceHealth.length === 0 && (
                <div className="muted-text">No runs recorded yet.</div>
              )}
              {data.monitoring.sourceHealth.slice(0, 5).map((s, i) => (
                <div key={`${s.source}-${s.at}-${i}`} className="muted-text">
                  <span className={s.ok ? "text-emerald-400" : "text-red-400"}>
                    {s.ok ? "OK" : "FAIL"}
                  </span>{" "}
                  {s.source} · {new Date(s.at).toLocaleTimeString()}
                  {s.message ? ` · ${s.message}` : ""}
                </div>
              ))}
            </div>
          </div>

          {/* Alerts */}
          <div>
            <div className="text-[0.65rem] font-bold tracking-widest text-foreground/70 mb-2">
              RECENT ALERTS
            </div>
            {data.monitoring.recentAlerts.length === 0 ? (
              <div className="text-xs muted-text">
                No alerts recorded yet. Run monitoring to start collecting history.
              </div>
            ) : (
              <div className="space-y-1.5">
                {data.monitoring.recentAlerts.slice(0, 12).map((alert) => (
                  <div
                    key={alert.id}
                    className="rounded-lg border border-white/10 bg-white/[0.02] p-2 text-xs flex items-start gap-2"
                  >
                    <Badge variant={levelVariant(alert.level)}>{alert.level}</Badge>
                    <div>
                      <div className="text-foreground">{alert.message}</div>
                      <div className="muted-text text-[0.6rem]">
                        {alert.type} · {new Date(alert.timestamp).toLocaleString()}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Recommendation history */}
          <div>
            <div className="text-[0.65rem] font-bold tracking-widest text-foreground/70 mb-2">
              RECENT RECOMMENDATIONS
            </div>
            {data.recommendations.length === 0 ? (
              <div className="text-xs muted-text">No recommendations recorded yet.</div>
            ) : (
              <div className="space-y-1.5">
                {data.recommendations.slice(0, 10).map((rec) => (
                  <div
                    key={rec.id}
                    className="rounded-lg border border-white/10 bg-white/[0.02] p-2 text-xs flex flex-wrap items-center justify-between gap-2"
                  >
                    <div>
                      <span className="text-foreground font-mono">
                        {shortenAddress(rec.votePubkey, 6)}
                      </span>
                      <span className="muted-text"> · {rec.profile}</span>
                    </div>
                    <div className="muted-text">
                      {formatNumber(rec.score, 1)}/100 · {rec.confidence} ·{" "}
                      {rec.commission}% comm.
                      {rec.netApyPct !== null
                        ? ` · ${formatNumber(rec.netApyPct, 2)}% net`
                        : ""}{" "}
                      · {new Date(rec.timestamp).toLocaleString()}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {data.warnings.length > 0 && (
            <div className="rounded-xl border border-amber-500/30 bg-amber-500/5 p-3 text-xs text-amber-300 space-y-1">
              {data.warnings.map((w, i) => (
                <div key={i}>{w}</div>
              ))}
            </div>
          )}
        </>
      )}
    </GlassCard>
  );
}
