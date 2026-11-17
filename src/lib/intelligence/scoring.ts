/**
 * SOLMINER Validator Intelligence Score — deterministic scoring engine.
 *
 * Design rules:
 *  - Pure functions: same inputs => same output.
 *  - No third-party scores are read. External services may supply raw
 *    evidence (uptime, skip rate), never a judgement.
 *  - Missing data lowers confidence and uses neutral values; it is never
 *    invented.
 *  - Methodology is versioned. Never mutate historical scores in place.
 */

import {
  SCORE_WEIGHTS,
  SCORING_METHODOLOGY_VERSION,
  type Confidence,
  type RiskLevel,
  type ScoreBreakdown,
  type ScoreContext,
  type ValidatorRawData,
  type ValidatorScore,
} from "./types";

export const MAX_CREDITS_PER_EPOCH = 432_000;
export const DEFAULT_BASE_YIELD_PCT = 7.0;
export const STALE_DATA_MS = 24 * 60 * 60 * 1000;

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

function hasNumber(value: number | null | undefined): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

/**
 * Derive a skip-rate estimate from epoch credits. Uses the last up-to-10
 * epochs and never returns a value outside 0..100.
 */
export function deriveSkipRatePct(
  epochCredits: Array<[number, number, number]> | null | undefined,
  window = 10
): number | null {
  if (!epochCredits || epochCredits.length === 0) return null;
  const slice = epochCredits.slice(-window);
  let earned = 0;
  let counted = 0;
  for (const [, credits, prevCredits] of slice) {
    if (!Number.isFinite(credits) || !Number.isFinite(prevCredits)) continue;
    const delta = credits - prevCredits;
    if (delta < 0) continue;
    earned += delta;
    counted += 1;
  }
  if (counted === 0) return null;
  const avgCredits = earned / counted;
  const success = clamp(avgCredits / MAX_CREDITS_PER_EPOCH, 0, 1);
  return round2((1 - success) * 100);
}

/** Net APY after commission. `grossApyPct` must be pre-commission. */
export function estimateNetApyPct(
  grossApyPct: number,
  commissionPct: number
): number {
  const commission = clamp(commissionPct, 0, 100);
  return grossApyPct * (1 - commission / 100);
}

function scoreReliability(data: ValidatorRawData): {
  normalized: number;
  value: number | null;
} {
  if (data.delinquent) return { normalized: 0, value: 0 };
  let uptime = hasNumber(data.uptimePct) ? data.uptimePct : null;
  if (uptime === null) {
    const skip = hasNumber(data.skipRatePct)
      ? data.skipRatePct
      : deriveSkipRatePct(data.epochCredits);
    // Skip rate is a proxy for uptime; cap the neutral value conservatively.
    uptime = skip === null ? 99.5 : clamp(100 - skip, 0, 100);
  }
  const normalized = clamp(uptime / 100, 0, 1);
  return { normalized, value: round2(uptime) };
}

function scoreVoting(data: ValidatorRawData): {
  normalized: number;
  value: number | null;
} {
  const skip = hasNumber(data.skipRatePct)
    ? data.skipRatePct
    : deriveSkipRatePct(data.epochCredits);
  const success = hasNumber(data.voteSuccessPct)
    ? data.voteSuccessPct
    : skip === null
      ? null
      : clamp(100 - skip, 0, 100);
  if (success === null) return { normalized: 0.85, value: null };
  return { normalized: clamp(success / 100, 0, 1), value: round2(success) };
}

function scoreRewards(
  data: ValidatorRawData,
  baseYieldPct: number
): { normalized: number; gross: number | null; net: number | null } {
  const gross = hasNumber(data.estimatedApyPct) ? data.estimatedApyPct : baseYieldPct;
  const net = estimateNetApyPct(gross, data.commission);
  const normalized = clamp(net / Math.max(baseYieldPct, 0.01), 0, 1);
  return {
    normalized,
    gross: round2(gross),
    net: round2(net),
  };
}

const COMMISSION_STEPS: Array<[number, number]> = [
  [0, 1],
  [5, 0.85],
  [10, 0.7],
  [20, 0.45],
  [50, 0.1],
  [100, 0],
];

function commissionNormalized(commissionPct: number): number {
  const c = clamp(commissionPct, 0, 100);
  for (let i = 1; i < COMMISSION_STEPS.length; i++) {
    const [x1, y1] = COMMISSION_STEPS[i - 1];
    const [x2, y2] = COMMISSION_STEPS[i];
    if (c <= x2) {
      const t = x2 === x1 ? 0 : (c - x1) / (x2 - x1);
      return clamp(y1 + (y2 - y1) * t, 0, 1);
    }
  }
  return 0;
}

function scoreCommission(data: ValidatorRawData): {
  normalized: number;
  increaseWarn: boolean;
  decreaseNote: boolean;
} {
  let normalized = commissionNormalized(data.commission);
  let increaseWarn = false;
  let decreaseNote = false;
  const history = data.commissionHistory;
  if (history && history.length >= 2) {
    const sorted = [...history].sort((a, b) => a.epoch - b.epoch);
    const prev = sorted[sorted.length - 2].commission;
    const current = sorted[sorted.length - 1].commission;
    if (current - prev >= 2) {
      normalized = clamp(normalized * 0.8, 0, 1);
      increaseWarn = true;
    } else if (prev - current >= 2) {
      decreaseNote = true;
    }
  }
  return { normalized, increaseWarn, decreaseNote };
}

function scoreConsistency(data: ValidatorRawData): {
  normalized: number;
  hasHistory: boolean;
} {
  const history = data.snapshotHistory;
  if (!history || history.length < 3) return { normalized: 0.6, hasHistory: false };
  const scores = history
    .map((p) => p.score)
    .filter((s): s is number => hasNumber(s));
  const values =
    scores.length >= 3
      ? scores
      : history
          .map((p) => p.uptimePct)
          .filter((s): s is number => hasNumber(s));
  if (values.length < 3) return { normalized: 0.6, hasHistory: false };
  const mean = values.reduce((a, b) => a + b, 0) / values.length;
  const variance =
    values.reduce((acc, v) => acc + (v - mean) ** 2, 0) / values.length;
  const stddev = Math.sqrt(variance);
  const normaliser = scores.length >= 3 ? 10 : 1;
  return {
    normalized: clamp(1 - stddev / normaliser, 0, 1),
    hasHistory: true,
  };
}

function scoreDecentralisation(
  data: ValidatorRawData,
  networkStakeLamports: number
): { normalized: number; share: number } {
  if (networkStakeLamports <= 0) return { normalized: 0.5, share: 0 };
  const share = clamp(data.activatedStakeLamports / networkStakeLamports, 0, 1);
  const scaled = Math.log10(1 + share * 1000) / 3;
  return { normalized: clamp(1 - scaled, 0, 1), share };
}

function scoreOperational(data: ValidatorRawData): {
  normalized: number;
  jito: boolean | null;
} {
  let score = 0.5;
  const jito = typeof data.jito === "boolean" ? data.jito : null;
  if (jito) score += 0.2;
  if (hasNumber(data.mevCommissionPct)) score += 0.1;
  if (data.nodePubkey && data.nodePubkey.length >= 32) score += 0.1;
  const sources = data.sources?.filter(Boolean) ?? (data.source ? [data.source] : []);
  if (sources.length >= 2) score += 0.1;
  return { normalized: clamp(score, 0, 1), jito };
}

function computeConfidence(
  data: ValidatorRawData,
  hasHistory: boolean
): { confidence: Confidence; fresh: boolean } {
  const fresh =
    !hasNumber(data.dataFreshnessMs) || data.dataFreshnessMs <= STALE_DATA_MS;
  const available = [
    hasNumber(data.uptimePct) || deriveSkipRatePct(data.epochCredits) !== null,
    hasNumber(data.skipRatePct) || deriveSkipRatePct(data.epochCredits) !== null,
    hasNumber(data.estimatedApyPct),
    hasHistory || (data.commissionHistory?.length ?? 0) >= 2,
    fresh,
  ].filter(Boolean).length;

  let confidence: Confidence;
  if (available >= 4) confidence = "HIGH";
  else if (available >= 2) confidence = "MEDIUM";
  else confidence = "LOW";

  // A completely fresh but evidence-poor validator cannot claim HIGH.
  if (!fresh && confidence === "HIGH") confidence = "MEDIUM";
  return { confidence, fresh };
}

function computeRisk(
  data: ValidatorRawData,
  confidence: Confidence,
  uptime: number | null,
  skip: number | null,
  netApy: number | null
): RiskLevel {
  if (data.delinquent) return "HIGH";
  if (data.commission >= 50) return "HIGH";
  if (confidence === "LOW") return "HIGH";
  if (hasNumber(skip) && skip > 10) return "HIGH";
  if (hasNumber(uptime) && uptime < 95) return "HIGH";
  if (hasNumber(netApy) && netApy <= 0) return "HIGH";

  if (data.commission >= 20) return "MEDIUM";
  if (confidence === "MEDIUM") return "MEDIUM";
  if (hasNumber(skip) && skip > 3) return "MEDIUM";
  if (hasNumber(uptime) && uptime < 99) return "MEDIUM";
  return "LOW";
}

/**
 * Calculate the SOLMINER Validator Intelligence Score for one validator.
 */
export function scoreValidator(
  data: ValidatorRawData,
  ctx: ScoreContext
): ValidatorScore {
  const now = ctx.now ?? Date.now();
  const baseYield = ctx.baseYieldPct ?? DEFAULT_BASE_YIELD_PCT;
  const networkStake = ctx.networkStakeLamports ?? 0;

  const reliability = scoreReliability(data);
  const voting = scoreVoting(data);
  const rewards = scoreRewards(data, baseYield);
  const commission = scoreCommission(data);
  const consistency = scoreConsistency(data);
  const decentralisation = scoreDecentralisation(data, networkStake);
  const operational = scoreOperational(data);
  const { confidence, fresh } = computeConfidence(data, consistency.hasHistory);
  const skipRate = hasNumber(data.skipRatePct)
    ? data.skipRatePct
    : deriveSkipRatePct(data.epochCredits);

  const breakdown: ScoreBreakdown = {
    reliability: round2(reliability.normalized * SCORE_WEIGHTS.reliability),
    voting: round2(voting.normalized * SCORE_WEIGHTS.voting),
    rewards: round2(rewards.normalized * SCORE_WEIGHTS.rewards),
    commission: round2(commission.normalized * SCORE_WEIGHTS.commission),
    consistency: round2(consistency.normalized * SCORE_WEIGHTS.consistency),
    decentralisation: round2(
      decentralisation.normalized * SCORE_WEIGHTS.decentralisation
    ),
    operational: round2(operational.normalized * SCORE_WEIGHTS.operational),
  };

  const total = round2(
    Object.values(breakdown).reduce((acc, v) => acc + v, 0)
  );

  const reasons: string[] = [];
  const warnings: string[] = [];

  if (data.delinquent) {
    warnings.push("Validator is currently delinquent.");
  } else {
    reasons.push(
      reliability.value !== null
        ? `Reliability ${reliability.value.toFixed(2)}% uptime.`
        : "Voting-based reliability evidence available."
    );
  }
  if (hasNumber(voting.value)) {
    reasons.push(`Vote success ${voting.value.toFixed(2)}%.`);
  } else {
    warnings.push("Skip/vote success rate unavailable; neutral vote score used.");
  }
  if (rewards.net !== null) {
    reasons.push(
      `Estimated net APY ${rewards.net.toFixed(2)}% after ${data.commission}% commission.`
    );
  }
  if (data.commission === 0) {
    reasons.push("Zero commission.");
  }
  if (commission.increaseWarn) {
    warnings.push("Commission increased by at least 2 points in recorded history.");
  }
  if (commission.decreaseNote) {
    reasons.push("Commission was reduced recently.");
  }
  if (!consistency.hasHistory) {
    warnings.push("Limited SOLMINER historical snapshots; consistency is neutral.");
  }
  if (!fresh) {
    warnings.push("Evidence is older than 24 hours.");
  }
  if (decentralisation.share > 0.1) {
    warnings.push(
      `Controls ${(decentralisation.share * 100).toFixed(2)}% of network stake.`
    );
  }
  if (!hasNumber(data.uptimePct)) {
    warnings.push("Uptime not provided by enrichment source.");
  }

  return {
    votePubkey: data.votePubkey,
    methodologyVersion: SCORING_METHODOLOGY_VERSION,
    computedAt: now,
    total: clamp(total, 0, 100),
    breakdown,
    normalized: {
      reliability: reliability.normalized,
      voting: voting.normalized,
      rewards: rewards.normalized,
      commission: commission.normalized,
      consistency: consistency.normalized,
      decentralisation: decentralisation.normalized,
      operational: operational.normalized,
    },
    confidence,
    risk: computeRisk(data, confidence, reliability.value, skipRate, rewards.net),
    reasons,
    warnings,
    inputs: {
      commission: data.commission,
      activatedStakeLamports: data.activatedStakeLamports,
      uptimePct: reliability.value,
      skipRatePct: skipRate,
      netApyPct: rewards.net,
      grossApyPct: rewards.gross,
      dataFreshnessMs: hasNumber(data.dataFreshnessMs) ? data.dataFreshnessMs : null,
      hasHistory: consistency.hasHistory,
    },
  };
}

/** Convenience: recompute a single category in isolation (for admin/tests). */
export function scoreCategory(
  category: keyof typeof SCORE_WEIGHTS,
  data: ValidatorRawData,
  ctx: ScoreContext = { networkStakeLamports: 0 }
): number {
  const full = scoreValidator(data, ctx);
  return full.breakdown[category];
}
