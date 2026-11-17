/**
 * SOLMINER ranking + personalised recommendation profiles.
 *
 * Profile scores re-weight the *normalised* category scores from the
 * deterministic scoring engine. They are preferences, not guarantees.
 */

import { scoreValidator } from "./scoring";
import {
  SCORE_WEIGHTS,
  SCORING_METHODOLOGY_VERSION,
  type Recommendation,
  type RecommendationCandidate,
  type RecommendationProfile,
  type ScoreCategory,
  type ScoreContext,
  type ValidatorRawData,
  type ValidatorScore,
} from "./types";

export const PROFILE_WEIGHTS: Record<
  RecommendationProfile,
  Record<ScoreCategory, number>
> = {
  CONSERVATIVE: {
    reliability: 35,
    voting: 20,
    rewards: 10,
    commission: 5,
    consistency: 20,
    decentralisation: 5,
    operational: 5,
  },
  BALANCED: { ...SCORE_WEIGHTS },
  REWARD_FOCUSED: {
    reliability: 15,
    voting: 15,
    rewards: 35,
    commission: 20,
    consistency: 5,
    decentralisation: 5,
    operational: 5,
  },
  DECENTRALISATION_FOCUSED: {
    reliability: 20,
    voting: 15,
    rewards: 10,
    commission: 5,
    consistency: 10,
    decentralisation: 30,
    operational: 10,
  },
};

export const PROFILE_LABELS: Record<RecommendationProfile, string> = {
  CONSERVATIVE: "Conservative",
  BALANCED: "Balanced",
  REWARD_FOCUSED: "Reward-focused",
  DECENTRALISATION_FOCUSED: "Decentralisation-focused",
};

export function profileScore(
  normalized: Record<ScoreCategory, number>,
  profile: RecommendationProfile
): number {
  const weights = PROFILE_WEIGHTS[profile];
  let total = 0;
  let weightSum = 0;
  for (const key of Object.keys(weights) as ScoreCategory[]) {
    total += normalized[key] * weights[key];
    weightSum += weights[key];
  }
  return weightSum === 0 ? 0 : Math.round((total / weightSum) * 10000) / 100;
}

export function isEligibleForRecommendation(validator: ValidatorRawData): boolean {
  if (validator.delinquent) return false;
  if (!validator.epochVoteAccount) return false;
  if (validator.commission < 0 || validator.commission > 100) return false;
  if (!validator.votePubkey || validator.votePubkey.length < 32) return false;
  if (!(validator.activatedStakeLamports > 0)) return false;
  return true;
}

/** Score and rank every validator with the base methodology. */
export function rankValidators(
  validators: ValidatorRawData[],
  ctx: ScoreContext
): Array<{ validator: ValidatorRawData; score: ValidatorScore; profileScore: number; rank: number }> {
  const scored = validators
    .filter((v) => v.votePubkey && v.votePubkey.length >= 32)
    .map((validator) => {
      const score = scoreValidator(validator, ctx);
      return {
        validator,
        score,
        profileScore: profileScore(score.normalized, "BALANCED"),
        rank: 0,
      };
    })
    .sort((a, b) => b.score.total - a.score.total);
  scored.forEach((row, idx) => {
    row.rank = idx + 1;
  });
  return scored;
}

const CATEGORY_LABELS: Record<ScoreCategory, string> = {
  reliability: "reliability",
  voting: "voting performance",
  rewards: "net rewards",
  commission: "commission",
  consistency: "historical consistency",
  decentralisation: "decentralisation",
  operational: "operational quality",
};

function buildReasons(
  row: RecommendationCandidate,
  profile: RecommendationProfile
): string[] {
  const weights = PROFILE_WEIGHTS[profile];
  const ordered = (Object.keys(weights) as ScoreCategory[]).sort(
    (a, b) => weights[b] - weights[a]
  );
  const reasons: string[] = [];
  reasons.push(
    `SOLMINER Intelligence Score ${row.score.total.toFixed(1)}/100 (${row.score.confidence} confidence).`
  );
  for (const category of ordered.slice(0, 3)) {
    const points = row.score.breakdown[category];
    if (points > 0) {
      reasons.push(
        `Strong ${CATEGORY_LABELS[category]} (${points.toFixed(1)} pts).`
      );
    }
  }
  if (row.validator.commission === 0) reasons.push("0% commission.");
  if (row.score.warnings.length) {
    reasons.push(`Watch: ${row.score.warnings[0]}`);
  }
  return reasons;
}

function candidate(
  row: { validator: ValidatorRawData; score: ValidatorScore; profileScore: number },
  profile: RecommendationProfile
): RecommendationCandidate {
  return {
    validator: row.validator,
    score: row.score,
    profileScore: profileScore(row.score.normalized, profile),
    reasons: [],
  };
}

/**
 * Build a personalised recommendation from the full validator set.
 * `validators` should already include any available historical evidence.
 */
export function buildRecommendation(
  validators: ValidatorRawData[],
  profile: RecommendationProfile,
  ctx: ScoreContext,
  meta: { dataSource: string; stale: boolean; now?: number }
): Recommendation {
  const now = meta.now ?? Date.now();
  const eligible = validators.filter(isEligibleForRecommendation);

  const ranked = eligible
    .map((validator) => {
      const score = scoreValidator(validator, ctx);
      return { validator, score, profileScore: profileScore(score.normalized, profile) };
    })
    .sort((a, b) => b.profileScore - a.profileScore || b.score.total - a.score.total);

  const candidates: RecommendationCandidate[] = ranked.slice(0, 3).map((row) => {
    const c = candidate(row, profile);
    c.reasons = buildReasons(c, profile);
    return c;
  });

  const primary = candidates[0] ?? null;
  const alternatives = candidates.slice(1);
  const explanation = primary
    ? `For a ${PROFILE_LABELS[profile].toLowerCase()} profile, ${primary.validator.name ?? primary.validator.votePubkey.slice(0, 8)} ranks highest at ${primary.profileScore.toFixed(1)}/100 on profile fit and ${primary.score.total.toFixed(1)}/100 on the base methodology. ${primary.reasons[1] ?? primary.reasons[0] ?? ""}`.trim()
    : "No eligible validator currently meets the recommendation requirements.";

  return {
    profile,
    methodologyVersion: SCORING_METHODOLOGY_VERSION,
    generatedAt: now,
    primary,
    alternatives,
    explanation,
    comparison: candidates,
    meta: {
      validatorsAnalysed: validators.length,
      eligible: eligible.length,
      dataSource: meta.dataSource,
      stale: meta.stale,
    },
  };
}

/** Named rankings required by the product spec. */
export function namedRankings(
  validators: ValidatorRawData[],
  ctx: ScoreContext
): Record<string, { votePubkey: string; name: string | null; value: number } | null> {
  const scored = rankValidators(validators, ctx).filter((r) =>
    isEligibleForRecommendation(r.validator)
  );
  const pick = (
    key: ScoreCategory,
    compare: (a: (typeof scored)[number], b: (typeof scored)[number]) => number
  ) => {
    if (scored.length === 0) return null;
    const best = [...scored].sort(compare)[0];
    return {
      votePubkey: best.validator.votePubkey,
      name: best.validator.name ?? null,
      value: Math.round(best.score.breakdown[key] * 100) / 100,
    };
  };
  const zeroCommission = scored.filter((r) => r.validator.commission === 0);
  return {
    best_overall: scored[0]
      ? {
          votePubkey: scored[0].validator.votePubkey,
          name: scored[0].validator.name ?? null,
          value: scored[0].score.total,
        }
      : null,
    best_reliability: pick("reliability", (a, b) => b.score.breakdown.reliability - a.score.breakdown.reliability),
    best_net_rewards: pick("rewards", (a, b) => b.score.breakdown.rewards - a.score.breakdown.rewards),
    best_consistency: pick("consistency", (a, b) => b.score.breakdown.consistency - a.score.breakdown.consistency),
    best_decentralisation: pick("decentralisation", (a, b) => b.score.breakdown.decentralisation - a.score.breakdown.decentralisation),
    best_zero_commission: zeroCommission.length
      ? {
          votePubkey: zeroCommission[0].validator.votePubkey,
          name: zeroCommission[0].validator.name ?? null,
          value: zeroCommission[0].score.total,
        }
      : null,
  };
}
