/**
 * SOLMINER continuous validator monitoring.
 *
 * Runs on a schedule (see vercel.json cron). It never moves a user's stake:
 * it only records snapshots and generates alerts for humans.
 */

import { assertServerOnly } from "@/lib/server-safe";
import { deriveValidatorAlerts } from "@/lib/intelligence/alerts";
import { scoreValidator } from "@/lib/intelligence/scoring";
import { isEligibleForRecommendation } from "@/lib/intelligence/ranking";
import {
  SCORING_METHODOLOGY_VERSION,
  type ValidatorAlert,
  type ValidatorSnapshot,
} from "@/lib/intelligence/types";
import type { SourceDivergenceStats } from "@/lib/intelligence/divergence";
import type { RunCostStats } from "@/lib/intelligence/run-cost";
import {
  dispatchWatchlistAlerts,
  type AlertDeliveryStats,
} from "@/services/premium/alert-delivery";
import { funnelStore } from "@/services/ops/funnel-store";
import { fetchLiveValidators } from "./data-source";
import { intelligenceStore } from "./history-store";
import { enrichWithHistory } from "./recommendation-service";

assertServerOnly();

export interface MonitoringSummary {
  ranAt: number;
  validators: number;
  snapshotsAdded: number;
  alerts: ValidatorAlert[];
  source: string;
  warnings: string[];
  eligible: number;
  averageScore: number;
  /** RPC-vs-StakeWiz divergence measured on this run. */
  sourceDivergence: SourceDivergenceStats;
  /** Cost measurement for this run (persisted on the source-health entry). */
  cost: RunCostStats;
  /** Watchlist Discord deliveries attempted for this run's alerts. */
  alertDelivery: AlertDeliveryStats;
}

export async function runMonitoring(): Promise<MonitoringSummary> {
  const startedAt = Date.now();
  const live = await fetchLiveValidators();
  const { enriched } = await enrichWithHistory(live.validators);
  const ctx = {
    networkStakeLamports: live.networkStakeLamports,
    now: live.fetchedAt,
  };

  const previous = await intelligenceStore.getLatestByValidator();
  const snapshots: ValidatorSnapshot[] = [];
  const alerts: ValidatorAlert[] = [];
  let scoreSum = 0;
  let eligible = 0;

  for (const validator of enriched) {
    const score = scoreValidator(validator, ctx);
    scoreSum += score.total;
    if (isEligibleForRecommendation(validator)) eligible += 1;

    snapshots.push({
      timestamp: live.fetchedAt,
      methodologyVersion: SCORING_METHODOLOGY_VERSION,
      votePubkey: validator.votePubkey,
      nodePubkey: validator.nodePubkey,
      name: validator.name ?? null,
      commission: validator.commission,
      activatedStakeLamports: validator.activatedStakeLamports,
      delinquent: validator.delinquent,
      epochVoteAccount: validator.epochVoteAccount,
      uptimePct: score.inputs.uptimePct,
      skipRatePct: score.inputs.skipRatePct,
      netApyPct: score.inputs.netApyPct,
      score: score.total,
      confidence: score.confidence,
      source: validator.source ?? null,
    });

    const label = validator.name ?? validator.votePubkey.slice(0, 8);
    alerts.push(
      ...deriveValidatorAlerts({
        validator,
        score,
        previous: previous.get(validator.votePubkey) ?? null,
        label,
        now: live.fetchedAt,
      })
    );
  }

  // Cost measured over fetch+score (before persistence writes, so runs stay
  // comparable); persisted on the run's source-health entry for trending.
  // storeDocBytes attributes the whole-document rewrite this append triggers.
  const storeDocBytes = await intelligenceStore
    .documentBytes()
    .catch(() => undefined);
  const cost: RunCostStats = {
    durationMs: Date.now() - startedAt,
    rpcCalls: live.rpcCalls,
    enrichmentBytes: live.enrichmentBytes,
    validatorsAnalysed: snapshots.length,
    ...(storeDocBytes !== undefined ? { storeDocBytes } : {}),
  };

  const { added } = await intelligenceStore.appendSnapshots(snapshots, {
    runAt: live.fetchedAt,
    source: live.source,
    sourceOk: live.enrichmentOk,
    message: live.warnings[0],
    divergence: live.divergence,
    cost,
  });
  await intelligenceStore.appendAlerts(alerts);

  // Funnel: count generated monitoring alerts (aggregate counters only).
  // record() fails soft internally; never blocks the run.
  for (let i = 0; i < alerts.length; i += 1) {
    await funnelStore.record({ event: "alert_created" });
  }

  // Pro watchlist delivery: best-effort batched Discord posts to watching
  // wallets that stored a webhook. Never fails the monitoring run.
  const alertDelivery = await dispatchWatchlistAlerts(alerts).catch(() => ({
    sent: 0,
    failed: 0,
  }));

  return {
    ranAt: live.fetchedAt,
    validators: snapshots.length,
    snapshotsAdded: added,
    alerts,
    source: live.source,
    warnings: live.warnings,
    eligible,
    averageScore:
      snapshots.length > 0 ? scoreSum / snapshots.length : 0,
    sourceDivergence: live.divergence,
    cost,
    alertDelivery,
  };
}

export async function getMonitoringStatus() {
  const status = await intelligenceStore.getStatus();
  const alerts = await intelligenceStore.getAlerts(50);
  return {
    ...status,
    recentAlerts: alerts,
    criticalAlerts: alerts.filter((a) => a.level === "CRITICAL").length,
    warningAlerts: alerts.filter((a) => a.level === "WARNING").length,
  };
}
