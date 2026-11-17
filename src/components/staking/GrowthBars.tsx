"use client";

import { formatSolShort } from "@/lib/formatting";
import { formatGrowthPct, formatGrowthSol, growthBarFraction, growthScale, type GrowthPoint } from "@/lib/staking/growth";

const DEFAULT_HEIGHT = 84;

interface GrowthBarsProps {
  points: GrowthPoint[];
  /** Pixel height of the bar area (labels sit outside it). */
  height?: number;
  /**
   * "both" (default) shows the percentage growth as the primary label on each
   * bar with the actual SOL profit underneath; "sol" and "pct" show only one
   * of those. The tooltip always carries both.
   */
  labelMode?: "sol" | "pct" | "both";
}

/**
 * Vertical bars: green above the baseline for growth, red below it for
 * decline. Each rising bar is labelled with its percentage growth (and the
 * exact SOL profit), so the percentage is visible as the chart goes up.
 * Heights use a square-root scale so a one-day bar is still visible next to
 * the one-year bar; the printed values stay exact.
 */
export function GrowthBars({ points, height = DEFAULT_HEIGHT, labelMode = "both" }: GrowthBarsProps) {
  if (points.length === 0) return null;

  const scale = growthScale(points);
  const maxNegative = Math.max(0, ...points.map((p) => -p.pct));
  const hasNegative = maxNegative > 0;
  const baseline = hasNegative ? Math.round(height * 0.62) : height;
  const usable = hasNegative
    ? Math.min(baseline - 6, height - baseline - 4)
    : baseline - 6;

  const ariaLabel = points
    .map((p) =>
      p.sol !== 0
        ? `${p.label} ${formatGrowthPct(p.pct)}, ${formatSolShort(p.sol)}`
        : `${p.label} ${formatGrowthPct(p.pct)}`
    )
    .join(", ");

  return (
    <div className="flex items-end gap-1.5" role="img" aria-label={`Projected growth: ${ariaLabel}`}>
      {points.map((point) => {
        const isPositive = point.pct > 0;
        const isNegative = point.pct < 0;
        const heightPx =
          point.pct === 0
            ? 2
            : Math.max(3, Math.round(growthBarFraction(point.pct, scale) * Math.max(usable, 0)));
        const top = point.pct >= 0 ? baseline - heightPx : baseline;
        const labelTone = isPositive
          ? "text-emerald-300"
          : isNegative
            ? "text-rose-300"
            : "text-foreground/60";
        const barTone = isPositive
          ? "bg-gradient-to-t from-emerald-600 to-emerald-400"
          : isNegative
            ? "bg-gradient-to-b from-rose-600 to-rose-400"
            : "bg-white/20";

        const pctLabel = formatGrowthPct(point.pct);
        const solLabel = formatGrowthSol(point.sol);

        return (
          <div key={point.id} className="flex min-w-0 flex-1 flex-col items-center gap-1">
            {labelMode === "both" ? (
              <span className="flex flex-col items-center leading-none gap-0.5">
                <span className={`text-[0.6rem] font-semibold tabular-nums ${labelTone}`}>
                  {pctLabel}
                </span>
                <span className="text-[0.5rem] tabular-nums text-foreground/50">
                  {solLabel}
                </span>
              </span>
            ) : (
              <span className={`text-[0.6rem] font-semibold tabular-nums ${labelTone}`}>
                {labelMode === "sol" ? solLabel : pctLabel}
              </span>
            )}
            <div className="relative w-full" style={{ height }}>
              <div
                className={`absolute left-1/2 w-6 max-w-[72%] -translate-x-1/2 rounded-sm ${barTone}`}
                style={{ height: heightPx, top }}
                title={`${point.label}: ${pctLabel}${
                  Math.abs(point.sol) > 0 ? ` (${formatSolShort(point.sol)})` : ""
                }`}
              />
            </div>
            <span className="text-[0.6rem] muted-text">{point.label}</span>
          </div>
        );
      })}
    </div>
  );
}
