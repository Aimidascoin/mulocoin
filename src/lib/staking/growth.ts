// Growth projections for staking pathways, in the shape the bar charts need.
//
// Native staking and liquid staking both pay in SOL: native via epoch rewards,
// liquid via a rising exchange rate. Either way the projected growth over a
// horizon is `apy x horizon / year`, which is what these bars plot. Sign is
// preserved so a negative (or unavailable) yield renders as a decline instead
// of a zero-height bar. Purely an estimate - no forecast, no compounding.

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
  /** Projected growth over the horizon, in percent of the position. */
  pct: number;
  /** Same growth expressed in SOL for the given balance (0 when no balance). */
  sol: number;
}

export interface GrowthInput {
  /** Net APY after fees, in percent. Negative means a projected decline. */
  netApyPct: number;
  /** Optional position size, so each point can also carry a SOL amount. */
  balanceSol?: number;
}

const PCT_PRECISION = 6;
const SOL_PRECISION = 12;

function finiteOrZero(value: number | null | undefined): number {
  return typeof value === "number" && Number.isFinite(value) ? value : 0;
}

export function projectGrowth({ netApyPct, balanceSol }: GrowthInput): GrowthPoint[] {
  const apy = finiteOrZero(netApyPct);
  const balance = Math.max(0, finiteOrZero(balanceSol));

  return GROWTH_HORIZONS.map((horizon) => {
    const pct = Number((apy * (horizon.days / 365)).toFixed(PCT_PRECISION));
    const sol = Number(((balance * pct) / 100).toFixed(SOL_PRECISION));
    return { ...horizon, pct, sol };
  });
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

export interface BreakEvenInput {
  positionSol: number;
  netApyPct: number;
  /** One-off cost to recover, in SOL (exit fee, rent not yet refunded, network fees). */
  costSol: number;
}

/**
 * Days of yield needed to cover a one-off cost, rounded to a tenth of a day.
 * Returns 0 when there is nothing to recover, and null when the position or
 * the yield is unusable (no honest answer exists).
 */
export function breakEvenDays({ positionSol, netApyPct, costSol }: BreakEvenInput): number | null {
  if (!Number.isFinite(positionSol) || positionSol <= 0) return null;
  if (!Number.isFinite(netApyPct) || netApyPct <= 0) return null;
  if (!Number.isFinite(costSol) || costSol <= 0) return 0;
  const dailySol = (positionSol * netApyPct) / 100 / 365;
  return Math.round((costSol / dailySol) * 10) / 10;
}
