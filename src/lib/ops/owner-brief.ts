/**
 * Owner Daily Brief — deterministic "backend intelligence" (pure logic).
 *
 * This is the Phase 1–3 owner brain: it reads already-computed health,
 * funnel, rewards and store signals and emits anomalies + recommended
 * actions. Same input ⇒ same output. It never invents a number: every
 * threshold below is checked against supplied evidence and missing
 * evidence is reported as unavailable, never as zero.
 */

import type { FunnelSummary } from "./funnel";
import type { RewardsReconciliation } from "@/lib/rewards/reconcile";
import {
  DIVERGENCE_CRITICAL_RATE,
  DIVERGENCE_MIN_COMPARED,
  DIVERGENCE_WARNING_RATE,
  MAX_PLAUSIBLE_DELTA_PCT,
  type SourceDivergenceStats,
} from "@/lib/intelligence/divergence";
import {
  COST_SPIKE_RATIO,
  type CostTrend,
  type RunCostStats,
} from "@/lib/intelligence/run-cost";

export type BriefSeverity = "critical" | "warning" | "info";

export interface BriefAnomaly {
  severity: BriefSeverity;
  code: string;
  title: string;
  detail: string;
  action: string;
}

export interface OwnerBriefInput {
  now: number;
  tradingEnabled: boolean;
  /** Latest per-source health from the intelligence store, newest entries. */
  sourceHealth: Array<{ source: string; ok: boolean; at: number; message?: string }>;
  /** Latest run's RPC-vs-StakeWiz divergence; absent/null when never measured. */
  sourceDivergence?: SourceDivergenceStats | null;
  /** Latest rewards-ledger reconciliation; absent/null when unconfigured. */
  rewardsReconciliation?: RewardsReconciliation | null;
  /** Monitoring run-cost trend vs trailing median; absent until measured. */
  runCostTrend?: CostTrend | null;
  /** Latest measured run cost; absent until a run is instrumented. */
  latestRunCost?: RunCostStats | null;
  /** Optional absolute cost caps (env-set server-side); null field = unbounded. */
  costBudget?: {
    maxDurationMs: number | null;
    maxStoreDocBytes: number | null;
  } | null;
  intelligenceLastRun: number | null;
  intelligenceAlerts: number;
  durableStore: boolean;
  redisConfigured: boolean;
  alertsConfigured: boolean;
  cronSecretConfigured: boolean;
  /** Null when the funnel store is unreadable; never fabricated. */
  funnel7d: FunnelSummary | null;
  funnel30d: FunnelSummary | null;
  rewards: {
    configured: boolean;
    poolUsedToday: number | null;
    poolCap: number | null;
    /** Points issued minus redeemed, converted at the live redemption rate by the caller. */
    outstandingMulo: number | null;
    pendingRedemptions: number | null;
    treasuryMulo: number | null;
  };
  curveProgressPct: number | null;
}

const DAY_MS = 24 * 60 * 60 * 1000;

/** Latest health entry per source (input is newest-first or oldest-first; we take max `at`). */
function latestPerSource(
  entries: OwnerBriefInput["sourceHealth"]
): Array<{ source: string; ok: boolean; at: number; message?: string }> {
  const latest = new Map<string, OwnerBriefInput["sourceHealth"][number]>();
  for (const entry of entries) {
    const prev = latest.get(entry.source);
    if (!prev || entry.at > prev.at) latest.set(entry.source, entry);
  }
  return [...latest.values()];
}

export function detectAnomalies(input: OwnerBriefInput): BriefAnomaly[] {
  const anomalies: BriefAnomaly[] = [];
  const push = (a: BriefAnomaly) => anomalies.push(a);

  if (!input.tradingEnabled) {
    push({
      severity: "critical",
      code: "TRADING_DISABLED",
      title: "Trading verification is failing",
      detail: "Mainnet/provider verification is not passing, so trading is disabled.",
      action: "Open /api/health and check which of the seven verification checks is false.",
    });
  }

  if (!input.durableStore || !input.redisConfigured) {
    push({
      severity: "warning",
      code: "STORE_NOT_DURABLE",
      title: "Durable storage is not configured",
      detail:
        "Intelligence history, funnel aggregates and the rewards ledger fall back to per-instance memory or local files, which serverless hosting does not preserve.",
      action: "Provision Upstash Redis (UPSTASH_REDIS_REST_URL/TOKEN) and redeploy.",
    });
  }

  if (!input.alertsConfigured) {
    push({
      severity: "warning",
      code: "ALERTS_NOT_CONFIGURED",
      title: "Ops webhook alerts are off",
      detail: "OPS_ALERT_WEBHOOK_URL is not set, so degradations are only in logs.",
      action: "Set a Slack/Discord incoming webhook in Vercel (server-only) and redeploy.",
    });
  }

  if (!input.cronSecretConfigured) {
    push({
      severity: "warning",
      code: "CRON_SECRET_MISSING",
      title: "Daily monitoring cron cannot run",
      detail: "CRON_SECRET is not configured, so the scheduled validator monitoring and brief digest refuse to run.",
      action: "Set CRON_SECRET in Vercel so Vercel Cron can call /api/ai/cron.",
    });
  }

  if (input.intelligenceLastRun === null) {
    push({
      severity: "warning",
      code: "MONITORING_NEVER_RUN",
      title: "Validator monitoring has never run",
      detail: "No intelligence snapshot run is recorded yet.",
      action: "Trigger a monitoring run from /admin (Intelligence section) or fix CRON_SECRET.",
    });
  } else if (input.now - input.intelligenceLastRun > 36 * 60 * 60 * 1000) {
    push({
      severity: "warning",
      code: "MONITORING_STALE",
      title: "Validator monitoring is stale",
      detail: `Last run was ${Math.round((input.now - input.intelligenceLastRun) / DAY_MS)} day(s) ago; the daily cron should run every day.`,
      action: "Check the /api/ai/cron logs and CRON_SECRET, then trigger a manual run from /admin.",
    });
  }

  for (const source of latestPerSource(input.sourceHealth)) {
    if (!source.ok) {
      push({
        severity: "warning",
        code: "SOURCE_DEGRADED",
        title: `Data source degraded: ${source.source}`,
        detail: source.message?.slice(0, 200) ?? "Latest health entry reports failure.",
        action: "Check that source's credentials/endpoint; scoring continues with lower confidence meanwhile.",
      });
    }
  }

  // Data-quality guard: enrichment source disagreeing with RPC on many top
  // validators means its uptime/skip/APY signals are suspect (RPC scoring
  // values themselves are unaffected). Small samples are ignored as noise.
  const divergence = input.sourceDivergence;
  if (
    divergence &&
    divergence.compared >= DIVERGENCE_MIN_COMPARED &&
    divergence.rate > DIVERGENCE_WARNING_RATE &&
    // Impossible percent delta (e.g. a pre-fix run that compared raw bps):
    // the measurement is unit-corrupted, so treat it as unmeasured.
    divergence.maxDeltaPct <= MAX_PLAUSIBLE_DELTA_PCT
  ) {
    push({
      severity: divergence.rate > DIVERGENCE_CRITICAL_RATE ? "critical" : "warning",
      code: "SOURCE_DIVERGENCE",
      title: "Enrichment source disagrees with RPC on commissions",
      detail:
        `${divergence.divergent} of ${divergence.compared} compared top validators differ by at least 1pt ` +
        `between StakeWiz and RPC (${(divergence.rate * 100).toFixed(1)}%; max ${divergence.maxDeltaPct} pts; ` +
        `enrichment coverage ${(divergence.coverage * 100).toFixed(0)}%).`,
      action:
        "RPC stays authoritative for scoring. Check the StakeWiz endpoint; if divergence persists, treat its enrichment signals as lower confidence.",
    });
  }

  // Cost optimizer guard: latest monitoring run far slower than its own
  // trailing median (RPC/StakeWiz latency, validator-set or store growth).
  const costTrend = input.runCostTrend;
  if (
    costTrend &&
    costTrend.medianDurationMs !== null &&
    costTrend.ratio !== null &&
    costTrend.ratio > COST_SPIKE_RATIO
  ) {
    push({
      severity: "warning",
      code: "COST_SPIKE",
      title: "Monitoring run cost spiked",
      detail: `Latest monitoring run took ${Math.round(costTrend.latestDurationMs)}ms vs a median of ${Math.round(costTrend.medianDurationMs)}ms over the prior ${costTrend.priorSamples} runs (${costTrend.ratio.toFixed(1)}x).`,
      action:
        "Check RPC/StakeWiz latency and intelligence-store growth in the cron logs; sustained spikes mean the daily intelligence run is getting expensive.",
    });
  }

  // Absolute budget caps (only when the operator configured them via env;
  // unset caps never fire — baselines must exist before caps are meaningful).
  const costBudget = input.costBudget;
  const latestCost = input.latestRunCost;
  if (costBudget && latestCost) {
    const breaches: string[] = [];
    if (
      costBudget.maxDurationMs !== null &&
      latestCost.durationMs > costBudget.maxDurationMs
    ) {
      breaches.push(
        `duration ${Math.round(latestCost.durationMs)}ms exceeds budget ${costBudget.maxDurationMs}ms`
      );
    }
    if (
      costBudget.maxStoreDocBytes !== null &&
      latestCost.storeDocBytes &&
      latestCost.storeDocBytes > costBudget.maxStoreDocBytes
    ) {
      breaches.push(
        `store document ${Math.round(latestCost.storeDocBytes)} bytes exceeds budget ${costBudget.maxStoreDocBytes} bytes`
      );
    }
    if (breaches.length > 0) {
      push({
        severity: "warning",
        code: "COST_BUDGET_EXCEEDED",
        title: "Monitoring run exceeded its cost budget",
        detail: `${breaches.join("; ")}.`,
        action:
          "Review the latest run in cron logs; raise the cap if the new level is expected, or investigate RPC/store growth if it is not.",
      });
    }
  }

  const funnel = input.funnel7d;
  if (!funnel) {
    push({
      severity: "info",
      code: "FUNNEL_UNAVAILABLE",
      title: "Funnel aggregates unavailable",
      detail: "The funnel store could not be read; traffic figures are unknown, not zero.",
      action: "Check Redis configuration/availability; the site itself is unaffected.",
    });
  } else {
    if (funnel.pageViews >= 20) {
      const rate = funnel.rates.walletConnectPerPageView;
      if (rate !== null && rate < 0.02) {
        push({
          severity: "warning",
          code: "LOW_WALLET_CONVERSION",
          title: "Very few visitors connect a wallet",
          detail: `${funnel.totals.wallet_connect ?? 0} wallet connects from ${funnel.pageViews} page views in 7 days (${(rate * 100).toFixed(1)}%).`,
          action: "Review wallet-connect friction (modal close times, mobile wallets) before buying more traffic.",
        });
      }
      const drop = funnel.previous.pageViewChangePct;
      if (drop !== null && drop <= -40) {
        push({
          severity: "warning",
          code: "TRAFFIC_DROP",
          title: "Traffic dropped sharply week over week",
          detail: `Page views changed ${drop}% vs the previous 7 days.`,
          action: "Check Search Console impressions and /api/health; look for a ranking or outage cause.",
        });
      }
    }
    if (funnel.pageViews >= 50 && (funnel.totals.stake_confirmed ?? 0) === 0) {
      push({
        severity: "info",
        code: "NO_STAKE_CONFIRMATIONS",
        title: "No confirmed stakes recorded in the funnel",
        detail: "Stake intent exists in page views, but no stake_confirmed events were recorded.",
        action: "Either staking conversion needs work, or the stake_confirmed instrumentation is missing — verify before changing marketing.",
      });
    }
  }

  const rewards = input.rewards;
  if (rewards.configured) {
    if (
      rewards.outstandingMulo !== null &&
      rewards.treasuryMulo !== null &&
      rewards.treasuryMulo > 0 &&
      rewards.outstandingMulo > rewards.treasuryMulo * 0.8
    ) {
      push({
        severity: "critical",
        code: "REWARDS_LIABILITY_HIGH",
        title: "Rewards liability is close to treasury balance",
        detail: `Outstanding points are worth ~${Math.round(rewards.outstandingMulo).toLocaleString()} MULO against a treasury of ~${Math.round(rewards.treasuryMulo).toLocaleString()} MULO.`,
        action: "Lower REWARDS_MULO_PER_POINT, top up the treasury, or slow emission before opening redemptions wider.",
      });
    }
    if (
      rewards.poolUsedToday !== null &&
      rewards.poolCap !== null &&
      rewards.poolCap > 0 &&
      rewards.poolUsedToday >= rewards.poolCap * 0.8
    ) {
      push({
        severity: "warning",
        code: "REWARD_POOL_NEAR_CAP",
        title: "Daily rewards pool is nearly exhausted",
        detail: `${rewards.poolUsedToday} of ${rewards.poolCap} points used today.`,
        action: "This is healthy demand hitting the cap; consider raising DAILY_POOL_CAP only if treasury runway allows.",
      });
    }
    if (rewards.pendingRedemptions !== null && rewards.pendingRedemptions > 0) {
      push({
        severity: "info",
        code: "PENDING_REDEMPTIONS",
        title: `${rewards.pendingRedemptions} redemption(s) awaiting payout`,
        detail: "Pending redemptions sit in the admin queue until you sign the treasury payout.",
        action: "Open /admin → Rewards Redemptions and pay or refund each pending row.",
      });
    }

    // Reconciler: ledger invariants (paid records vs counter, pending vs
    // outstanding, treasury coverage) re-checked every brief generation.
    // Unavailable reconciliation is silence, never a fabricated pass.
    const reconciliation = input.rewardsReconciliation;
    if (reconciliation && reconciliation.status === "drift") {
      push({
        severity: "critical",
        code: "REWARDS_DRIFT",
        title: "Rewards ledger does not reconcile",
        detail: reconciliation.drift.join(" "),
        action:
          "Pause new redemptions until the ledger matches: inspect /admin Rewards Redemptions, the issued/redeemed counters in Redis, and the treasury balance.",
      });
    }
  }

  if (input.curveProgressPct === null) {
    push({
      severity: "info",
      code: "CURVE_UNAVAILABLE",
      title: "Bonding-curve progress unavailable",
      detail: "The curve read failed, so graduation progress is unknown rather than zero.",
      action: "Check RPC reachability; trading verification above will usually show the same fault.",
    });
  } else if (input.curveProgressPct >= 90) {
    push({
      severity: "info",
      code: "GRADUATION_NEAR",
      title: "Bonding curve is near graduation",
      detail: `Curve progress is ${input.curveProgressPct.toFixed(1)}% of the target.`,
      action: "Prepare the post-graduation checklist (rewards redemption opens, liquidity migration) before it completes.",
    });
  }

  const severityRank: Record<BriefSeverity, number> = { critical: 0, warning: 1, info: 2 };
  return anomalies.sort(
    (a, b) => severityRank[a.severity] - severityRank[b.severity] || a.code.localeCompare(b.code)
  );
}

export function buildRecommendations(input: OwnerBriefInput, anomalies: BriefAnomaly[]): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  const add = (text: string) => {
    if (!seen.has(text)) {
      seen.add(text);
      out.push(text);
    }
  };

  for (const anomaly of anomalies) add(anomaly.action);

  const funnel = input.funnel30d ?? input.funnel7d;
  if (funnel && funnel.pageViews > 0) {
    const learnViews = funnel.topPages
      .filter((p) => p.path.startsWith("/learn"))
      .reduce((sum, p) => sum + p.views, 0);
    if (learnViews >= funnel.pageViews * 0.25) {
      add("Learning content is a top entry point: keep a visible “Stake SOL” call-to-action on every guide (already the pattern) and mine Search Console for the next guide topics.");
    }
    if ((funnel.rates.stakeIntentPerPageView ?? 0) >= 0.2) {
      add("Staking intent is strong: protect the staking page's speed and wallet-connect reliability above new features this week.");
    }
  }

  if (anomalies.length === 0) {
    add("No anomalies detected. Spend this cycle on the growth loop: one new learn guide from Search Console queries, and one retention alert improvement.");
  }

  return out;
}

export interface OwnerBrief {
  generatedAt: number;
  methodology: "OWNER-BRIEF-1.0";
  health: { tradingEnabled: boolean };
  anomalies: BriefAnomaly[];
  recommendations: string[];
  counts: { critical: number; warning: number; info: number };
}

export function buildOwnerBrief(input: OwnerBriefInput): OwnerBrief {
  const anomalies = detectAnomalies(input);
  return {
    generatedAt: input.now,
    methodology: "OWNER-BRIEF-1.0",
    health: { tradingEnabled: input.tradingEnabled },
    anomalies,
    recommendations: buildRecommendations(input, anomalies),
    counts: {
      critical: anomalies.filter((a) => a.severity === "critical").length,
      warning: anomalies.filter((a) => a.severity === "warning").length,
      info: anomalies.filter((a) => a.severity === "info").length,
    },
  };
}
