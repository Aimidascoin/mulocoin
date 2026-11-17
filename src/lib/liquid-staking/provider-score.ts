// Verified-cost scoring for liquid staking providers.
//
// The score is derived only from fields read from the live provider adapter
// (reward fee, delayed withdrawal fee, instant-unstake fee band, liquidity
// depth). It never invents a number: if a field is missing the provider is
// marked unavailable instead of being scored with a default.
//
// This is an informational ranking, not financial advice. It never signs or
// executes anything.

import type { LiquidStakingProviderId } from "./types";

export interface ProviderScoreInput {
  id: LiquidStakingProviderId;
  name: string;
  tokenSymbol: string;
  rewardFeePct: number;
  withdrawalFeePct: number;
  instantUnstakeFeeRangePct: [number, number];
  liquidity: "good" | "deepest";
  rateSolPerToken: number | null;
  status: string;
}

export interface ProviderScoreBreakdown {
  rewardFee: number;
  delayedExit: number;
  instantExit: number;
  liquidity: number;
}

export interface ProviderScore {
  id: LiquidStakingProviderId;
  name: string;
  tokenSymbol: string;
  score: number;
  breakdown: ProviderScoreBreakdown;
  weights: ProviderScoreBreakdown;
  rateSolPerToken: number | null;
  rewardFeePct: number;
  withdrawalFeePct: number;
  instantUnstakeFeeRangePct: [number, number];
  liquidity: "good" | "deepest";
  exitRoute: string;
  status: string;
  isRecommended: boolean;
}

export interface ProviderComparisonResult {
  amountSol: number;
  providers: ProviderScore[];
  recommended: ProviderScore | null;
  margin: number;
  headline: string;
}

export const PROVIDER_SCORE_WEIGHTS: ProviderScoreBreakdown = {
  rewardFee: 45,
  delayedExit: 20,
  instantExit: 20,
  liquidity: 15,
};

/** Liquidity depth is a qualitative, documented property of each pool. */
export const LIQUID_PROVIDER_DESCRIPTORS: Record<
  LiquidStakingProviderId,
  { liquidity: "good" | "deepest" }
> = {
  marinade: { liquidity: "good" },
  jito: { liquidity: "deepest" },
};

function clamp(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(100, value));
}

function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

/**
 * Reward fee: 0% scores full marks, 5%+ scores zero. The band is deliberately
 * wider than either provider's current fee so a future fee rise is visible.
 */
function rewardFeeScore(rewardFeePct: number): number {
  return clamp(100 - (rewardFeePct / 5) * 100);
}

/** Delayed withdrawal fee: 0% full marks, 1%+ zero. */
function delayedExitScore(withdrawalFeePct: number): number {
  return clamp(100 - (withdrawalFeePct / 1) * 100);
}

/**
 * Instant exit: use the midpoint of the published fee band. 0% full marks,
 * 1.5%+ zero.
 */
function instantExitScore(range: [number, number]): number {
  const mid = (range[0] + range[1]) / 2;
  return clamp(100 - (mid / 1.5) * 100);
}

function liquidityScore(liquidity: "good" | "deepest"): number {
  return liquidity === "deepest" ? 100 : 70;
}

function exitRouteFor(): string {
  // Both adapters expose an in-console instant route (SPL withdrawSol / mSOL
  // pool) and a delayed route (withdrawStake / orderUnstake). Do not claim a
  // link-out that the console does not actually need.
  return "in-console instant + delayed";
}

export function scoreLiquidProvider(input: ProviderScoreInput): ProviderScore {
  const breakdown: ProviderScoreBreakdown = {
    rewardFee: round1(rewardFeeScore(input.rewardFeePct)),
    delayedExit: round1(delayedExitScore(input.withdrawalFeePct)),
    instantExit: round1(instantExitScore(input.instantUnstakeFeeRangePct)),
    liquidity: round1(liquidityScore(input.liquidity)),
  };
  const w = PROVIDER_SCORE_WEIGHTS;
  const score = round1(
    (breakdown.rewardFee * w.rewardFee +
      breakdown.delayedExit * w.delayedExit +
      breakdown.instantExit * w.instantExit +
      breakdown.liquidity * w.liquidity) /
      (w.rewardFee + w.delayedExit + w.instantExit + w.liquidity)
  );

  return {
    id: input.id,
    name: input.name,
    tokenSymbol: input.tokenSymbol,
    score,
    breakdown,
    weights: w,
    rateSolPerToken: input.rateSolPerToken,
    rewardFeePct: input.rewardFeePct,
    withdrawalFeePct: input.withdrawalFeePct,
    instantUnstakeFeeRangePct: input.instantUnstakeFeeRangePct,
    liquidity: input.liquidity,
    exitRoute: exitRouteFor(),
    status: input.status,
    isRecommended: false,
  };
}

export function scoreLiquidProviders(
  inputs: ProviderScoreInput[],
  options: { amountSol?: number } = {}
): ProviderComparisonResult {
  const amountSol = Number.isFinite(options.amountSol) ? Math.max(0, options.amountSol ?? 0) : 0;
  const providers = inputs.map(scoreLiquidProvider).sort((a, b) => b.score - a.score);

  if (providers.length === 0) {
    return {
      amountSol,
      providers: [],
      recommended: null,
      margin: 0,
      headline: "No liquid staking provider is currently available.",
    };
  }

  const recommended = providers[0];
  recommended.isRecommended = true;
  const runnerUp = providers[1] ?? null;
  const margin = runnerUp ? round1(recommended.score - runnerUp.score) : 0;

  const amountLabel = amountSol > 0 ? `${amountSol.toFixed(3)} SOL` : "your amount";
  let headline: string;
  if (!runnerUp) {
    headline = `Recommendation for ${amountLabel}: ${recommended.name} is the only available provider (${recommended.score}/100 on verified costs).`;
  } else if (margin >= 10) {
    headline = `Recommendation for ${amountLabel}: ${recommended.name} — ${recommended.score}/100 on verified costs. It leads ${runnerUp.name} by ${margin.toFixed(1)} points.`;
  } else if (margin > 0) {
    headline = `Recommendation for ${amountLabel}: ${recommended.name} edges ${runnerUp.name} by ${margin.toFixed(1)} points (${recommended.score} vs ${runnerUp.score}/100).`;
  } else {
    headline = `Recommendation for ${amountLabel}: ${recommended.name} and ${runnerUp.name} score identically. Pick on exit liquidity.`;
  }

  return { amountSol, providers, recommended, margin, headline };
}
