// Projected earnings for a liquid-staking position.
//
// mSOL and JitoSOL pay rewards by the exchange rate rising, not by minting a
// separate reward token, so there is nothing to claim: the projection is just
// `balance x net APY`, split into day / week / month / year buckets. The split
// is linear and ignores compounding (immaterial at one year). This is an
// estimate built from a static gross-APY assumption minus the provider's
// reward fee - never a promise and never a substitute for the live rate.

import { compareLiquidProviders, type ProviderComparison } from "./recommendation";

export const DAYS_PER_YEAR = 365;
export const WEEKS_PER_YEAR = 52;
export const MONTHS_PER_YEAR = 12;

export interface EarningsProjectionInput {
  /** Current position value in SOL (token balance x exchange rate). */
  solEquivalent: number;
  /** Net APY after the provider's reward fee, in percent (e.g. 7.29). */
  netApyPct: number;
}

export interface EarningsProjection {
  /** True only when there is a positive balance and a positive APY. */
  eligible: boolean;
  netApyPct: number;
  dailySol: number;
  weeklySol: number;
  monthlySol: number;
  yearlySol: number;
  /** Position value after the first month / year of linear accrual. */
  valueAfterMonthSol: number;
  valueAfterYearSol: number;
}

export interface EarningsProjectionUsd {
  dailyUsd: number;
  weeklyUsd: number;
  monthlyUsd: number;
  yearlyUsd: number;
}

// SOL earnings on a small position are in the 1e-5 range; round well past the
// UI's precision so repeated conversions do not drift.
const SOL_PRECISION = 12;

function roundSol(value: number): number {
  return Number(value.toFixed(SOL_PRECISION));
}

function positiveOrZero(value: number): number {
  return Number.isFinite(value) && value > 0 ? value : 0;
}

export function projectEarnings({ solEquivalent, netApyPct }: EarningsProjectionInput): EarningsProjection {
  const balance = positiveOrZero(solEquivalent);
  const apy = positiveOrZero(netApyPct);
  const eligible = balance > 0 && apy > 0;
  const yearlySol = eligible ? balance * (apy / 100) : 0;
  const monthlySol = yearlySol / MONTHS_PER_YEAR;

  return {
    eligible,
    netApyPct: apy,
    dailySol: roundSol(yearlySol / DAYS_PER_YEAR),
    weeklySol: roundSol(yearlySol / WEEKS_PER_YEAR),
    monthlySol: roundSol(monthlySol),
    yearlySol: roundSol(yearlySol),
    valueAfterMonthSol: roundSol(balance + monthlySol),
    valueAfterYearSol: roundSol(balance + yearlySol),
  };
}

/** USD view of a projection, or null when no usable SOL price is available. */
export function earningsUsd(
  projection: EarningsProjection,
  solPriceUsd: number | null | undefined
): EarningsProjectionUsd | null {
  if (!Number.isFinite(solPriceUsd) || (solPriceUsd ?? 0) <= 0) return null;
  const price = solPriceUsd as number;
  return {
    dailyUsd: projection.dailySol * price,
    weeklyUsd: projection.weeklySol * price,
    monthlyUsd: projection.monthlySol * price,
    yearlyUsd: projection.yearlySol * price,
  };
}

/** Net APY used by the recommendation engine for a provider (after reward fee). */
export function netApyPctForProvider(id: "marinade" | "jito"): number {
  const match: ProviderComparison | undefined = compareLiquidProviders().find((p) => p.id === id);
  return match?.netApyPct ?? 0;
}
