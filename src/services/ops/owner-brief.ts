/**
 * Owner Daily Brief assembly (server-only).
 *
 * Gathers live evidence — provider verification, intelligence store status,
 * funnel aggregates, rewards liability, treasury/curve reads — and feeds it
 * to the pure detector in `src/lib/ops/owner-brief.ts`. Every read fails
 * soft to `null` (unknown), never to an invented zero.
 */

import { assertServerOnly } from "@/lib/server-safe";
import { LAMPORTS_PER_SOL, PublicKey } from "@solana/web3.js";
import { buildProviderVerification, tradingEnabled } from "@/lib/trading/provider";
import { intelligenceStore } from "@/services/validator-intelligence/history-store";
import { funnelStore } from "./funnel-store";
import { buildOwnerBrief, type OwnerBrief } from "@/lib/ops/owner-brief";
import { alertsConfigured } from "@/lib/ops/alerts";
import { redisConfigured } from "@/lib/redis-rest";
import { getServerConnection } from "@/services/solana/server";
import { CREATOR_WALLET, MULO_MINT } from "@/lib/constants";
import { MULOCOIN } from "@/lib/mulocoin";
import { readBondingCurve, buildPumpFunMarket } from "@/lib/trading/pumpfun/curve";
import { getMuloBalanceUi } from "@/lib/rewards/verify";
import {
  DAILY_POOL_CAP,
  muloPerPoint,
  utcDay,
} from "@/lib/rewards/quests";
import {
  getJson,
  getNumber,
  listRedemptionIds,
  REDEEM_KEEP,
  rewardKeys,
  rewardsConfigured,
  type RedemptionRecord,
} from "@/lib/rewards/store";
import {
  reconcileRewards,
  type RewardsReconciliation,
} from "@/lib/rewards/reconcile";
import type { FunnelSummary } from "@/lib/ops/funnel";
import { getLiquidStakingRevenueConfig } from "@/lib/liquid-staking/revenue-config";
import type { SourceDivergenceStats } from "@/lib/intelligence/divergence";
import {
  computeCostTrend,
  type CostTrend,
  type RunCostStats,
} from "@/lib/intelligence/run-cost";
import { generateNarrative } from "./narrator";

assertServerOnly();

export interface OwnerBriefReport extends OwnerBrief {
  funnel7d: FunnelSummary | null;
  funnel30d: FunnelSummary | null;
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
  ops: {
    durableStore: boolean;
    redisConfigured: boolean;
    alertsConfigured: boolean;
    cronSecretConfigured: boolean;
  };
  fees: {
    stakingDepositFeeBps: number;
    tradingPartnerFeeRatioConfigured: boolean;
  };
  /** Optional LLM rephrasing of this report; null when not configured/valid. */
  narrative: string | null;
}

async function readRewardsSummary(treasuryMulo: number | null) {
  const empty = {
    configured: false,
    poolUsedToday: null as number | null,
    poolCap: DAILY_POOL_CAP,
    totalIssuedPoints: null as number | null,
    outstandingMulo: null as number | null,
    pendingRedemptions: null as number | null,
    pendingLiabilityMulo: null as number | null,
    treasuryMulo,
    reconciliation: reconcileRewards({
      configured: false,
      issuedTotalPoints: null,
      redeemedTotalBaseUnits: null,
      paidWindowBaseUnits: null,
      redeemListComplete: true,
      pendingBaseUnits: null,
      treasuryMulo: null,
      muloPerPoint: muloPerPoint(),
      decimals: MULOCOIN.decimals,
    }),
  };
  if (!rewardsConfigured()) return empty;
  try {
    const day = utcDay();
    const [poolUsed, issuedTotal, redeemedBase, redeemIds] = await Promise.all([
      getNumber(rewardKeys.pool(day)),
      getNumber(rewardKeys.issuedTotal()),
      getNumber(rewardKeys.redeemedTotal()),
      listRedemptionIds(100),
    ]);
    let pendingRedemptions = 0;
    let pendingLiabilityMulo = 0;
    let pendingBaseUnits = 0;
    let paidBaseUnits = 0;
    for (const rid of redeemIds) {
      const rec = await getJson<RedemptionRecord>(rewardKeys.redeem(rid)).catch(() => null);
      const amt = Number(rec?.muloBaseUnits);
      if (rec?.status === "pending") {
        pendingRedemptions += 1;
        pendingLiabilityMulo += Number(rec.muloBaseUnits) / 10 ** MULOCOIN.decimals;
        if (Number.isFinite(amt)) pendingBaseUnits += amt;
      } else if (rec?.status === "paid" && Number.isFinite(amt)) {
        paidBaseUnits += amt;
      }
    }
    const redeemedMulo = redeemedBase / 10 ** MULOCOIN.decimals;
    const outstandingMulo = Math.max(0, issuedTotal * muloPerPoint() - redeemedMulo);
    // Reconciler: re-checks ledger invariants in base units (unclamped
    // outstanding, so redeemed-exceeds-issued drift stays visible).
    const reconciliation = reconcileRewards({
      configured: true,
      issuedTotalPoints: issuedTotal,
      redeemedTotalBaseUnits: redeemedBase,
      paidWindowBaseUnits: paidBaseUnits,
      redeemListComplete: redeemIds.length < REDEEM_KEEP,
      pendingBaseUnits,
      treasuryMulo,
      muloPerPoint: muloPerPoint(),
      decimals: MULOCOIN.decimals,
    });
    return {
      configured: true,
      poolUsedToday: poolUsed,
      poolCap: DAILY_POOL_CAP,
      totalIssuedPoints: issuedTotal,
      outstandingMulo,
      pendingRedemptions,
      pendingLiabilityMulo,
      treasuryMulo,
      reconciliation,
    };
  } catch {
    return empty;
  }
}

function parseBudgetCap(raw: string | undefined): number | null {
  const trimmed = raw?.trim();
  if (!trimmed) return null;
  const n = Number(trimmed);
  return Number.isFinite(n) && n > 0 ? n : null;
}

export async function buildOwnerBriefReport(now: number = Date.now()): Promise<OwnerBriefReport> {
  const connection = getServerConnection();
  const creator = new PublicKey(CREATOR_WALLET);

  const [verification, storeStatus, funnel7d, funnel30d, treasuryMulo, treasurySol, curveProgressPct] =
    await Promise.all([
      buildProviderVerification().catch(() => null),
      intelligenceStore.getStatus().catch(() => null),
      funnelStore.getSummary(7, now),
      funnelStore.getSummary(30, now),
      getMuloBalanceUi(creator).catch(() => null),
      connection
        .getBalance(creator)
        .then((l) => l / LAMPORTS_PER_SOL)
        .catch(() => null),
      readBondingCurve(connection, new PublicKey(MULO_MINT))
        .then((c) => {
          if (!c.state) return null;
          const market = buildPumpFunMarket(c.state, MULO_MINT, c.bondingCurve);
          return Math.min(
            100,
            (market.realSolReserves / MULOCOIN.graduationTargetSol) * 100
          );
        })
        .catch(() => null),
    ]);

  const rewards = await readRewardsSummary(treasuryMulo);
  const enabled = verification ? tradingEnabled(verification) : false;
  // Reuse the canonical fee config (default 10 bps = 0.10% when unset) so
  // the brief can never disagree with what the staking UI actually charges.
  const stakingDepositFeeBps = getLiquidStakingRevenueConfig().feeBps;

  // Latest measured RPC-vs-StakeWiz divergence (data-quality guard input),
  // plus per-run cost samples for the cost-trend guard (cost optimizer v1).
  let sourceDivergence: SourceDivergenceStats | null = null;
  let sourceDivergenceAt = -1;
  let latestRunCost: RunCostStats | null = null;
  let latestRunCostAt = -1;
  const costSamples: Array<{ at: number; durationMs: number }> = [];
  for (const entry of storeStatus?.sourceHealth ?? []) {
    if (entry.divergence && entry.at > sourceDivergenceAt) {
      sourceDivergence = entry.divergence;
      sourceDivergenceAt = entry.at;
    }
    if (entry.cost) {
      costSamples.push({ at: entry.at, durationMs: entry.cost.durationMs });
      if (entry.at > latestRunCostAt) {
        latestRunCost = entry.cost;
        latestRunCostAt = entry.at;
      }
    }
  }
  const runCostTrend = computeCostTrend(costSamples);
  const costBudget = {
    maxDurationMs: parseBudgetCap(process.env.COST_BUDGET_MAX_DURATION_MS),
    maxStoreDocBytes: parseBudgetCap(process.env.COST_BUDGET_MAX_STORE_BYTES),
  };

  const brief = buildOwnerBrief({
    now,
    tradingEnabled: enabled,
    sourceHealth: storeStatus?.sourceHealth ?? [],
    sourceDivergence,
    intelligenceLastRun: storeStatus?.lastRun ?? null,
    intelligenceAlerts: storeStatus?.alerts ?? 0,
    durableStore: redisConfigured(),
    redisConfigured: redisConfigured(),
    alertsConfigured: alertsConfigured(),
    cronSecretConfigured: Boolean(process.env.CRON_SECRET?.trim()),
    funnel7d,
    funnel30d,
    rewards: {
      configured: rewards.configured,
      poolUsedToday: rewards.poolUsedToday,
      poolCap: rewards.poolCap,
      outstandingMulo: rewards.outstandingMulo,
      pendingRedemptions: rewards.pendingRedemptions,
      treasuryMulo: rewards.treasuryMulo,
    },
    rewardsReconciliation: rewards.reconciliation,
    runCostTrend,
    latestRunCost,
    costBudget,
    curveProgressPct,
  });

  const report = {
    ...brief,
    funnel7d,
    funnel30d,
    rewards: { ...rewards, treasurySol },
    curveProgressPct,
    intelligence: storeStatus
      ? {
          snapshots: storeStatus.snapshots,
          validatorsTracked: storeStatus.validatorsTracked,
          alerts: storeStatus.alerts,
          lastRun: storeStatus.lastRun,
          runs: storeStatus.runs,
          storePath: storeStatus.storePath,
          sourceDivergence,
          latestRunCost,
          runCostTrend,
          storeReadBytes: storeStatus.storeReadBytes,
          storeWriteBytes: storeStatus.storeWriteBytes,
        }
      : null,
    ops: {
      durableStore: redisConfigured(),
      redisConfigured: redisConfigured(),
      alertsConfigured: alertsConfigured(),
      cronSecretConfigured: Boolean(process.env.CRON_SECRET?.trim()),
    },
    fees: {
      stakingDepositFeeBps,
      tradingPartnerFeeRatioConfigured: Boolean(
        process.env.PUMPAPI_PARTNER_FEE_RATIO?.trim()
      ),
    },
  };

  const narrative = await generateNarrative(report).catch(() => null);
  return { ...report, narrative };
}
