"use client";

import { narrateGrowth, formatDateDMY } from "@/lib/staking/inception-growth";
import type { InceptionGrowth } from "@/lib/staking/inception-growth";

export interface GrowthReportProps {
  label: string;
  growth: InceptionGrowth;
}

/**
 * A plain-English report of what is happening with one investment since its
 * inception date. Every figure is measured from real data (deposits, daily
 * snapshots, live value); windows without real history say so instead of
 * projecting. The report re-renders with the live balance every few seconds.
 */
export function GrowthReport({ label, growth }: GrowthReportProps) {
  const sentences = narrateGrowth(label, growth);

  return (
    <div className="rounded-xl border border-white/10 bg-white/[0.02] p-3 space-y-2">
      <div className="text-xs font-semibold text-foreground">
        Growth report — {label}
      </div>

      {growth.measurable && growth.inceptionMs !== null && growth.investedSol !== null ? (
        <div className="grid grid-cols-2 gap-x-3 gap-y-1 text-[0.62rem]">
          <div className="muted-text">Since</div>
          <div className="text-foreground">{formatDateDMY(growth.inceptionMs)}</div>
          <div className="muted-text">You put in</div>
          <div className="text-foreground">{growth.investedSol.toFixed(6).replace(/\.?0+$/, "")} SOL</div>
          <div className="muted-text">Worth now</div>
          <div className="text-foreground">{growth.currentSol.toFixed(6).replace(/\.?0+$/, "")} SOL</div>
          <div className="muted-text">Total growth</div>
          <div
            className={
              growth.growthPct > 0
                ? "text-emerald-300 font-semibold"
                : growth.growthPct < 0
                  ? "text-rose-300 font-semibold"
                  : "text-foreground/70"
            }
          >
            {growth.growthPct > 0 ? "+" : ""}
            {growth.growthPct.toFixed(4)}% ({growth.growthSol > 0 ? "+" : ""}
            {growth.growthSol.toFixed(6).replace(/\.?0+$/, "")} SOL)
          </div>
        </div>
      ) : (
        <div className="text-[0.62rem] muted-text">
          No deposit record yet — nothing to measure. Showing 0%.
        </div>
      )}

      <div className="space-y-0.5 border-t border-white/10 pt-2">
        {growth.windows.map((w) => (
          <div key={w.days} className="flex items-center justify-between text-[0.62rem]">
            <span className="muted-text">Last {w.label}</span>
            {w.available ? (
              <span
                className={
                  w.pct > 0
                    ? "text-emerald-300 font-semibold tabular-nums"
                    : w.pct < 0
                      ? "text-rose-300 font-semibold tabular-nums"
                      : "text-foreground/70 tabular-nums"
                }
              >
                {w.pct > 0 ? "+" : ""}
                {w.pct.toFixed(4)}% ({w.sol > 0 ? "+" : ""}
                {w.sol.toFixed(6).replace(/\.?0+$/, "")} SOL)
              </span>
            ) : (
              <span className="muted-text tabular-nums">
                not enough history (need {w.needDays} day{w.needDays === 1 ? "" : "s"})
              </span>
            )}
          </div>
        ))}
      </div>

      <div className="space-y-1 border-t border-white/10 pt-2">
        {sentences.map((s, i) => (
          <p key={i} className="text-[0.62rem] text-foreground/80 leading-snug">
            {s}
          </p>
        ))}
      </div>
    </div>
  );
}
