// Shared shapes and helpers for the real staking-growth bars.
//
// The bars are fed by measured daily snapshots (see ./growth-history.ts), not
// by an APY projection. Nothing here forecasts a future amount; sign is
// preserved only so a real decline renders below the baseline as a red bar.

import { formatSolShort } from "@/lib/formatting";

export type GrowthHorizonId = "day" | "week" | "month" | "year";

export interface GrowthHorizon {
  id: GrowthHorizonId;
  label: string;
  /** Days in the horizon. A month is 365/12 so `pct` equals `apy / 12`. */
  days: number;
}

export const GROWTH_HORIZONS: readonly GrowthHorizon[] = [
  { id: "day", label: "Day", days: 1 },
  { id: "week", label: "Week", days: 7 },
  { id: "month", label: "Month", days: 365 / 12 },
  { id: "year", label: "Year", days: 365 },
] as const;

export interface GrowthPoint extends GrowthHorizon {
  /** Measured growth over the horizon, in percent of the snapshot baseline. */
  pct: number;
  /** Same growth expressed in SOL for the measured balance. */
  sol: number;
  /** "real" = measured from snapshots; "pending" = not enough history yet. */
  status: "real" | "pending";
  /** Whole days still needed before a real reading exists (0 when real). */
  needDays: number;
  /** Snapshot the real reading was measured from. */
  baseSol?: number;
  baseAt?: number;
}

/** Largest absolute percentage in a series, for bar scaling. Never returns 0. */
export function growthScale(points: GrowthPoint[]): number {
  const maxAbs = points.reduce((max, point) => Math.max(max, Math.abs(point.pct)), 0);
  return maxAbs > 0 ? maxAbs : 1;
}

/**
 * Bar-height fraction for a value on a square-root scale.
 *
 * Linear heights would make a one-day bar 1/365th of the year bar - present in
 * the data, invisible on screen. The square root keeps every horizon readable
 * while preserving order; the printed percentages stay exact.
 */
export function growthBarFraction(pct: number, scale: number): number {
  if (!Number.isFinite(pct) || !Number.isFinite(scale) || scale <= 0) return 0;
  return Math.sqrt(Math.abs(pct) / scale);
}

/**
 * Percent label with enough precision to keep small horizons readable:
 * 0.02% for a day, 7.29% for a year.
 */
export function formatGrowthPct(pct: number): string {
  if (!Number.isFinite(pct)) return "—";
  const abs = Math.abs(pct);
  if (abs === 0) return "0.000%";
  const digits = abs >= 1 ? 2 : abs >= 0.01 ? 3 : 4;
  return `${pct > 0 ? "+" : ""}${pct.toFixed(digits)}%`;
}

/**
 * SOL amount for a bar label, without the trailing unit (the axis already says
 * SOL). Uses the same precision ladder as the rest of the UI so a day's profit
 * stays readable on a small position.
 */
export function formatGrowthSol(sol: number): string {
  if (!Number.isFinite(sol)) return "—";
  return formatSolShort(sol).replace(/\s*SOL$/, "");
}

/** Exit cost in SOL for a position at a given percentage fee. */
export function exitCostSol(positionSol: number, feePct: number): number {
  if (!Number.isFinite(positionSol) || positionSol <= 0) return 0;
  if (!Number.isFinite(feePct) || feePct <= 0) return 0;
  return Number(((positionSol * feePct) / 100).toFixed(9));
}

/**
 * A saved deposit that differs from the live position by more than a quarter
 * cannot be explained by staking yield over a short window. Flag it so a real
 * loss reading is not mistaken for a market move — usually a partial exit left
 * the stored cost basis behind.
 */
export function basisLooksStale(investedSol: number, currentSol: number): boolean {
  if (!Number.isFinite(investedSol) || investedSol <= 0) return false;
  if (!Number.isFinite(currentSol) || currentSol <= 0) return false;
  return Math.abs(currentSol - investedSol) / investedSol > 0.25;
}

export interface CostCoverage {
  /** The measured gain has already covered the cost. */
  covered: boolean;
  /** Real SOL still missing; 0 when already covered. */
  shortfallSol: number;
}

/**
 * Whether the one-off cost is covered by the gain actually measured so far.
 * Reports a real shortfall instead of forecasting how many days it might take.
 * Returns null when there is no cost or no measured gain to compare.
 */
export function costCoverage(
  gainSol: number | null,
  costSol: number | null
): CostCoverage | null {
  if (costSol === null || !Number.isFinite(costSol) || costSol <= 0) return null;
  if (gainSol === null || !Number.isFinite(gainSol)) return null;
  const shortfallSol = Math.max(0, Number((costSol - gainSol).toFixed(12)));
  return { covered: shortfallSol === 0, shortfallSol };
}
