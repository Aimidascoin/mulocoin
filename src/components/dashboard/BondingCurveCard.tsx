"use client";

import { useBondingCurve } from "@/hooks/useBondingCurve";
import { GlassCard } from "@/components/ui/GlassCard";
import { ProgressBar } from "@/components/ui/ProgressBar";
import { DataState } from "@/components/ui/DataState";
import { formatNumber, formatCompact } from "@/lib/formatting";

export function BondingCurveCard() {
  const { data, reload } = useBondingCurve();

  return (
    <GlassCard>
      <div className="flex items-center justify-between mb-3">
        <h3 className="text-sm font-bold uppercase tracking-widest">
          Bonding Curve
        </h3>
      </div>

      <DataState
        status={data.status}
        loadingLines={4}
        loadingMessage="Loading bonding curve state..."
        onRetry={reload}
        unavailableMessage="Bonding curve data unavailable"
      >
        <div className="flex items-end justify-between mb-3">
          <div>
            <p className="muted-text text-[0.65rem] uppercase tracking-widest mb-1">
              Current Progress
            </p>
            <p className="text-lg font-bold tabular-nums">
              {data.currentSol !== null
                ? `${formatNumber(data.currentSol, 3)} SOL`
                : "--"}
              <span className="muted-text font-normal text-sm"> / {formatNumber(data.targetSol, 2)} SOL</span>
            </p>
          </div>
          {data.progressPct !== null && (
            <p className="gold-text font-black text-2xl tabular-nums">
              {formatNumber(data.progressPct, 1)}%
            </p>
          )}
        </div>

        {data.progressPct !== null && (
          <ProgressBar
            value={data.progressPct}
            label={
              data.progressPct >= 100
                ? "Graduation target reached"
                : `${formatCompact(data.targetSol - (data.currentSol ?? 0))} SOL remaining to graduation`
            }
          />
        )}

        <p className="mt-3 text-xs muted-text">
          Graduation Target: <span className="gold-text font-semibold">85 SOL</span>
        </p>
        {data.progressPct !== null && data.progressPct >= 100 && (
          <p className="mt-1 text-xs text-emerald-400">
            The bonding curve has graduated to liquidity.
          </p>
        )}
      </DataState>
    </GlassCard>
  );
}