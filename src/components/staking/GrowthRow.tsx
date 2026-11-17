"use client";

import { formatNumber, formatSolShort } from "@/lib/formatting";
import type { GrowthPoint } from "@/lib/staking/growth";
import { GrowthBars } from "./GrowthBars";

export interface GrowthRowProps {
  label: string;
  note: string;
  apyPct: number;
  /** Live SOL value of the position; 0 renders the empty state. */
  balanceSol: number;
  /** Recorded deposit amount, or null when there is no local record. */
  investedSol: number | null;
  /** Days since that deposit, or null when unknown. */
  sinceDays: number | null;
  exitFeePct: number;
  /** Exit fee in SOL, or null when the pathway has no protocol exit fee. */
  exitFeeSol: number | null;
  /** Days of yield needed to cover the exit fee, or null when unknown. */
  breakEven: number | null;
  points: GrowthPoint[];
  /** Empty-state wording, e.g. "No Jito position yet". */
  emptyLabel: string;
}

/**
 * One pathway in the growth card: the ACUTAL position's projected profit as
 * day / week / month / year bars, then the cost basis and the exit-fee
 * break-even that tells the user when withdrawing stops eating their yield.
 */
export function GrowthRow({
  label,
  note,
  apyPct,
  balanceSol,
  investedSol,
  sinceDays,
  exitFeePct,
  exitFeeSol,
  breakEven,
  points,
  emptyLabel,
}: GrowthRowProps) {
  const gain = investedSol !== null ? balanceSol - investedSol : null;
  const breakEvenCovered = breakEven !== null && sinceDays !== null && sinceDays >= breakEven;

  return (
    <div className="rounded-xl border border-white/10 bg-white/[0.02] p-3 space-y-2">
      <div className="flex items-baseline justify-between gap-2">
        <div className="text-xs font-semibold text-foreground">
          {label}
          <span className="ml-1 text-[0.55rem] font-normal muted-text">{note}</span>
        </div>
        <div className="text-xs font-semibold text-foreground tabular-nums">
          {formatNumber(apyPct, 2)}%
        </div>
      </div>

      {balanceSol > 0 ? (
        <>
          <GrowthBars points={points} />
          <div className="space-y-0.5 text-[0.6rem] muted-text">
            <div>
              Position {formatSolShort(balanceSol)} →{" "}
              <span className="text-emerald-300">+{formatSolShort(points[3].sol)} / year</span>
            </div>
            {investedSol !== null && gain !== null ? (
              <div>
                Invested {formatSolShort(investedSol)}
                {sinceDays !== null ? ` ${formatNumber(sinceDays, 1)} days ago` : ""} ·{" "}
                <span className={gain >= 0 ? "text-emerald-300" : "text-rose-300"}>
                  {gain >= 0 ? "+" : ""}
                  {formatSolShort(gain)} since deposit
                </span>
              </div>
            ) : (
              <div>No local deposit record — charting the live balance only.</div>
            )}
            {exitFeeSol !== null && exitFeeSol > 0 && breakEven !== null ? (
              <div>
                Exit fee {formatNumber(exitFeePct, 2)}% = {formatSolShort(exitFeeSol)} ·{" "}
                {breakEvenCovered ? (
                  <span className="text-emerald-300">already covered by yield</span>
                ) : (
                  `covered after ${formatNumber(breakEven, 1)} days`
                )}
              </div>
            ) : (
              <div>No protocol exit fee — deactivation costs only the network fee.</div>
            )}
          </div>
        </>
      ) : (
        <div className="flex h-[118px] flex-col items-center justify-center gap-1 rounded-lg border border-dashed border-white/10 px-2 text-center text-[0.65rem] muted-text">
          <span>{emptyLabel}</span>
          <span className="text-[0.55rem]">Deposit to chart your own growth.</span>
        </div>
      )}
    </div>
  );
}
