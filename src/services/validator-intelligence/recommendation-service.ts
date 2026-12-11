/**
 * SOLMINER recommendation orchestration: live data -> history -> ranking.
 */

import { assertServerOnly } from "@/lib/server-safe";
import {
  buildRecommendation,
  namedRankings,
  rankValidators,
} from "@/lib/intelligence/ranking";
import { assessEligibility } from "@/lib/intelligence/eligibility";
import { DEFAULT_BASE_YIELD_PCT } from "@/lib/intelligence/scoring";
import {
  SCORING_METHODOLOGY_VERSION,
  type Recommendation,
  type RecommendationProfile,
  type SnapshotHistoryPoint,
  type ValidatorRawData,
} from "@/lib/intelligence/types";
import type { SourceDivergenceStats } from "@/lib/intelligence/divergence";
import {
  fetchLiveValidators,
  fetchVoteAccountEvidence,
} from "./data-source";
import { intelligenceStore } from "./history-store";

assertServerOnly();

const LIVE_CACHE_MS = 45_000;

interface LiveCache {
  at: number;
  validators: ValidatorRawData[];
  networkStakeLamports: number;
  source: string;
  stale: boolean;
  warnings: string[];
  divergence: SourceDivergenceStats;
}

let liveCache: LiveCache | null = null;

export async function getLiveValidators(force = false): Promise<LiveCache> {
  if (!force && liveCache && Date.now() - liveCache.at < LIVE_CACHE_MS) {
    return { ...liveCache, stale: false };
  }
  const result = await fetchLiveValidators();
  liveCache = {
    at: result.fetchedAt,
    validators: result.validators,
    networkStakeLamports: result.networkStakeLamports,
    source: result.source,
    stale: false,
    warnings: result.warnings,
    divergence: result.divergence,
  };
  return liveCache;
}

export async function enrichWithHistory(validators: ValidatorRawData[]): Promise<{
  enriched: ValidatorRawData[];
  historyCoverage: number;
}> {
  const history = await intelligenceStore.getAllHistory(90);
  if (!history.length) return { enriched: validators, historyCoverage: 0 };

  const grouped = new Map<string, SnapshotHistoryPoint[]>();
  for (const snap of history) {
    const list = grouped.get(snap.votePubkey) ?? [];
    list.push({
      timestamp: snap.timestamp,
      uptimePct: snap.uptimePct,
      skipRatePct: snap.skipRatePct,
      score: snap.score,
      commission: snap.commission,
      activatedStakeLamports: snap.activatedStakeLamports,
    });
    grouped.set(snap.votePubkey, list);
  }
  let withHistory = 0;
  const enriched = validators.map((v) => {
    const points = grouped.get(v.votePubkey);
    if (!points) return v;
    withHistory += 1;
    return { ...v, snapshotHistory: points.slice(-90) };
  });
  return {
    enriched,
    historyCoverage: validators.length ? withHistory / validators.length : 0,
  };
}

export interface RecommendationResult extends Recommendation {
  warnings: string[];
  historyCoverage: number;
  /** RPC-vs-StakeWiz divergence on the live fetch behind this result. */
  sourceDivergence: SourceDivergenceStats;
}

export async function recommend(
  profile: RecommendationProfile = "BALANCED",
  opts: { force?: boolean } = {}
): Promise<RecommendationResult> {
  const live = await getLiveValidators(opts.force);
  const { enriched, historyCoverage } = await enrichWithHistory(live.validators);
  const ctx = {
    networkStakeLamports: live.networkStakeLamports,
    baseYieldPct: DEFAULT_BASE_YIELD_PCT,
    now: Date.now(),
  };
  const recommendation = buildRecommendation(enriched, profile, ctx, {
    dataSource: live.source,
    stale: Date.now() - live.at > 10 * 60 * 1000,
    now: ctx.now,
  });

  if (recommendation.primary) {
    await intelligenceStore.appendRecommendation({
      id: `${recommendation.generatedAt}-${recommendation.primary.validator.votePubkey}`,
      timestamp: recommendation.generatedAt,
      profile,
      votePubkey: recommendation.primary.validator.votePubkey,
      methodologyVersion: SCORING_METHODOLOGY_VERSION,
      score: recommendation.primary.score.total,
      confidence: recommendation.primary.score.confidence,
      commission: recommendation.primary.validator.commission,
      netApyPct: recommendation.primary.score.inputs.netApyPct,
      alternatives: recommendation.alternatives.map(
        (a) => a.validator.votePubkey
      ),
    });
  }

  return {
    ...recommendation,
    warnings: live.warnings,
    historyCoverage,
    sourceDivergence: live.divergence,
  };
}

export async function scoredValidators(opts: { force?: boolean } = {}) {
  const live = await getLiveValidators(opts.force);
  const { enriched, historyCoverage } = await enrichWithHistory(live.validators);
  const ctx = {
    networkStakeLamports: live.networkStakeLamports,
    baseYieldPct: DEFAULT_BASE_YIELD_PCT,
    now: Date.now(),
  };
  return {
    rows: rankValidators(enriched, ctx),
    rankings: namedRankings(enriched, ctx),
    fetchedAt: live.at,
    source: live.source,
    stale: Date.now() - live.at > 10 * 60 * 1000,
    warnings: live.warnings,
    historyCoverage,
    sourceDivergence: live.divergence,
    networkStakeLamports: live.networkStakeLamports,
  };
}

export async function verifyValidatorEligibility(
  votePubkey: string,
  expectedVotePubkey?: string | null
) {
  const evidence = await fetchVoteAccountEvidence(votePubkey);
  return assessEligibility({
    ...evidence,
    expectedVotePubkey: expectedVotePubkey ?? votePubkey,
  });
}
