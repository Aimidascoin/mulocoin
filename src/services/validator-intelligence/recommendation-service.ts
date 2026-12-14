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
  type RecommendationCandidate as ScoredRecommendationCandidate,
  type SnapshotHistoryPoint,
  type ValidatorRawData,
  type ValidatorSnapshot,
} from "@/lib/intelligence/types";
import type { SourceDivergenceStats } from "@/lib/intelligence/divergence";
import {
  fetchLiveValidators,
  fetchVoteAccountEvidence,
} from "./data-source";
import {
  intelligenceStore,
  type StoredRecommendation,
} from "./history-store";

/**
 * Recommendation appends are deduped within this window: every append
 * rewrites the whole intelligence store document, and public staking-page
 * views repeat the same primary recommendation many times per hour.
 */
export const RECOMMENDATION_DEDUPE_MS = 60 * 60 * 1000;

export interface RecommendationCandidate {
  profile: string;
  votePubkey: string;
  commission: number;
}

/**
 * True when a recommendation record should be persisted. Skips only when
 * the latest record for the same profile already carries the same primary
 * validator with the same commission inside the dedupe window.
 */
export function shouldAppendRecommendation(
  latest: ReadonlyArray<{
    profile: string;
    votePubkey: string;
    commission: number;
    timestamp: number;
  }>,
  candidate: RecommendationCandidate,
  now: number
): boolean {
  const prev = latest.find((r) => r.profile === candidate.profile);
  if (!prev) return true;
  if (
    prev.votePubkey !== candidate.votePubkey ||
    prev.commission !== candidate.commission
  ) {
    return true;
  }
  return now - prev.timestamp >= RECOMMENDATION_DEDUPE_MS;
}

/**
 * Removes embedded 90-day snapshot history from recommendation candidates
 * for free-tier callers (history depth is the Pro gate; the scored
 * recommendation itself stays free). Internal dedupe/append logic uses
 * the unstripped result before this is applied at return time.
 */
export function stripSnapshotHistory(
  result: RecommendationResult
): RecommendationResult {
  const strip = (c: ScoredRecommendationCandidate): ScoredRecommendationCandidate => ({
    ...c,
    validator: { ...c.validator, snapshotHistory: undefined },
  });
  return {
    ...result,
    primary: result.primary ? strip(result.primary) : null,
    alternatives: result.alternatives.map(strip),
    comparison: result.comparison.map(strip),
  };
}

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

export async function enrichWithHistory(
  validators: ValidatorRawData[],
  historyOverride?: readonly ValidatorSnapshot[]
): Promise<{
  enriched: ValidatorRawData[];
  historyCoverage: number;
}> {
  const history = historyOverride ?? (await intelligenceStore.getAllHistory(90));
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
  opts: { force?: boolean; premium?: boolean } = {}
): Promise<RecommendationResult> {
  const live = await getLiveValidators(opts.force);
  // Single store read serves both history enrichment and dedupe checks;
  // on failure enrich falls back to its own read and dedupe fails open.
  const context = await intelligenceStore
    .getRecommendationContext()
    .catch(() => null);
  const { enriched, historyCoverage } = await enrichWithHistory(
    live.validators,
    context?.history
  );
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
    const record: StoredRecommendation = {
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
    };
    // Dedupe: identical primary recommendations within the window would
    // each force a whole-store rewrite. Uses the single context read above;
    // a failed read fails open (append as before) so recommendation
    // history is never lost to it.
    const recent = context?.recommendations ?? [];
    if (shouldAppendRecommendation(recent, record, recommendation.generatedAt)) {
      await intelligenceStore.appendRecommendation(record);
    }
  }

  const result: RecommendationResult = {
    ...recommendation,
    warnings: live.warnings,
    historyCoverage,
    sourceDivergence: live.divergence,
  };
  return opts.premium ? result : stripSnapshotHistory(result);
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
