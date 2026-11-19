"use client";

import { formatSolShort } from "@/lib/formatting";
import { formatGrowthPct } from "@/lib/staking/growth";
import type { InceptionSeriesPoint } from "@/lib/staking/inception-growth";
import type { InceptionGrowth } from "@/lib/staking/inception-growth";

export interface GrowthChartProps {
  label: string;
  growth: InceptionGrowth;
  /** Shown when there is no position yet. */
  emptyLabel: string;
}

const W = 120;
const H = 44;
const PAD = 4;

/** Map a real observation series to an SVG polyline. Pure, SSR-safe. */
function chartGeometry(points: InceptionSeriesPoint[]) {
  const pcts = points.map((p) => p.pct);
  const min = Math.min(0, ...pcts);
  const max = Math.max(0, ...pcts);
  const span = max - min || 1;
  const lo = min - span * 0.12;
  const hi = max + span * 0.12;
  const y = (pct: number) => PAD + ((hi - pct) / (hi - lo)) * (H - PAD * 2);
  const x = (i: number) =>
    points.length <= 1 ? W / 2 : PAD + (i / (points.length - 1)) * (W - PAD * 2);
  return {
    line: points.map((p, i) => `${x(i).toFixed(2)},${y(p.pct).toFixed(2)}`).join(" "),
    area: `M ${x(0).toFixed(2)} ${y(0).toFixed(2)} L ${points
      .map((p, i) => `${x(i).toFixed(2)},${y(p.pct).toFixed(2)}`)
      .join(" L ")} L ${x(points.length - 1).toFixed(2)} ${y(0).toFixed(2)} Z`,
    zeroY: y(0),
    lastX: x(points.length - 1),
    lastY: y(points[points.length - 1]?.pct ?? 0),
  };
}

/**
 * ONE simple graph per investment: how much it has grown since the day the
 * user deposited, in percent and in SOL. Built only from real observations
 * (deposit -> daily snapshots -> live value); nothing is projected and no APY
 * is shown. The live point moves with the app's 3-second balance refresh.
 */
export function GrowthChart({ label, growth, emptyLabel }: GrowthChartProps) {
  if (growth.currentSol <= 0) {
    return (
      <div className="rounded-xl border border-white/10 bg-white/[0.02] p-3 text-center text-[0.7rem] muted-text">
        {emptyLabel} — deposit to see your growth.
      </div>
    );
  }

  const measurable = growth.measurable;
  const rising = measurable && growth.growthPct > 0;
  const falling = measurable && growth.growthPct < 0;
  const tone = rising ? "text-emerald-300" : falling ? "text-rose-300" : "text-foreground/70";
  const stroke = rising ? "#34d399" : falling ? "#fb7185" : "#94a3b8";

  const points = measurable ? growth.points : [];
  const geom = points.length ? chartGeometry(points) : null;
  const since =
    measurable && growth.inceptionMs
      ? `Since you put in ${formatSolShort(growth.investedSol)} on ${new Date(
          growth.inceptionMs
        ).toLocaleDateString()}`
      : "Showing 0 until there is a real deposit to measure from.";

  return (
    <div className="rounded-xl border border-white/10 bg-white/[0.02] p-3 space-y-2">
      <div className="text-xs font-semibold text-foreground">{label}</div>

      <div className="flex items-end gap-3">
        <div className={`text-2xl font-semibold tabular-nums leading-none ${tone}`}>
          {measurable ? formatGrowthPct(growth.growthPct) : "0.000%"}
        </div>
        <div className={`pb-0.5 text-xs tabular-nums ${tone}`}>
          {measurable && growth.growthSol !== 0
            ? `${growth.growthSol > 0 ? "+" : ""}${formatSolShort(growth.growthSol)}`
            : "0 SOL"}
        </div>
      </div>

      {geom ? (
        <svg
          viewBox={`0 0 ${W} ${H}`}
          preserveAspectRatio="none"
          className="h-12 w-full"
          role="img"
          aria-label={`${label} growth since deposit ${formatGrowthPct(growth.growthPct)}`}
        >
          <line
            x1="0"
            y1={geom.zeroY}
            x2={W}
            y2={geom.zeroY}
            stroke="#ffffff"
            strokeOpacity="0.12"
            strokeDasharray="2 3"
          />
          {points.length > 1 && (
            <path d={geom.area} fill={stroke} fillOpacity="0.10" stroke="none" />
          )}
          <polyline
            points={geom.line}
            fill="none"
            stroke={stroke}
            strokeWidth="1.6"
            strokeLinejoin="round"
            strokeLinecap="round"
            vectorEffect="non-scaling-stroke"
          />
          <circle cx={geom.lastX} cy={geom.lastY} r="1.8" fill={stroke} />
        </svg>
      ) : (
        <div className="flex h-12 items-center">
          <div className="h-px w-full border-t border-dashed border-white/15" />
        </div>
      )}

      <div className="text-[0.62rem] muted-text">{since}</div>
      <div className="text-[0.58rem] muted-text italic">
        Up = growing, down = losing. Updates as your balance changes.
      </div>
    </div>
  );
}
