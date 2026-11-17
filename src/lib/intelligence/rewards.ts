/**
 * SOLMINER staking reward estimation.
 *
 * Estimates are variable and never guaranteed. Gross APY is pre-commission;
 * net APY applies the validator commission exactly once.
 */

import { estimateNetApyPct } from "./scoring";
import type { RewardEstimate } from "./types";

export const REWARD_DISCLAIMER =
  "Staking rewards are variable and are not guaranteed. Estimated returns are based on available validator and network information and may change.";

const EPOCHS_PER_YEAR = 365.25 * 24 * 60 * 60 / (2 * 24 * 60 * 60); // ~182.6 * 2-day epochs

export interface RewardInput {
  amountSol: number;
  grossApyPct: number;
  commissionPct: number;
  solPriceUsd?: number | null;
}

export function estimateRewards({
  amountSol,
  grossApyPct,
  commissionPct,
  solPriceUsd = null,
}: RewardInput): RewardEstimate {
  const safeAmount = Math.max(0, amountSol || 0);
  const gross = Math.max(0, grossApyPct || 0);
  const netApy = estimateNetApyPct(gross, commissionPct);

  const annualSol = safeAmount * (netApy / 100);
  const monthlySol = annualSol / 12;
  const weeklySol = annualSol / 52;

  const usd = (sol: number) =>
    solPriceUsd !== null && Number.isFinite(solPriceUsd)
      ? Math.round(sol * solPriceUsd * 100) / 100
      : null;

  return {
    amountSol: safeAmount,
    netApyPct: Math.round(netApy * 100) / 100,
    grossApyPct: Math.round(gross * 100) / 100,
    solPriceUsd,
    weekly: { sol: weeklySol, usd: usd(weeklySol) },
    monthly: { sol: monthlySol, usd: usd(monthlySol) },
    annual: { sol: annualSol, usd: usd(annualSol) },
    disclaimer: REWARD_DISCLAIMER,
  };
}

/** Approximate epochs per year, exposed for UI copy. */
export function epochsPerYear(): number {
  return Math.round(EPOCHS_PER_YEAR);
}
