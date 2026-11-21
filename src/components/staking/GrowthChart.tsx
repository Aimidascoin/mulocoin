"use client";

import { formatGrowthPct } from "@/lib/staking/growth";
import { formatDateDMY } from "@/lib/staking/inception-growth";
import type { InceptionGrowth, InceptionSeriesPoint } from "@/lib/staking/inception-growth";

export interface GrowthChartProps {
  label: string;
  growth: InceptionGrowth;
  /** Shown when there is no position yet. */
  emptyLabel: string;
  /** Optional CTA appended to the empty label; omit for a failed/unavailable read. */
  emptySuffix?: string;
}

const W = 150;
const H = 64;
const PAD_X = 6;
const PAD_Y = 6;
const AXIS_W = 26;

/** Left-axis % ticks: 0, ±5, ±10, ... covering the data range. */
function axisTicks(points: InceptionSeriesPoint[]) {
  const pcts = points.map((p) => p.pct);
  const min = Math.min(0, ...pcts);
  const max = Math.max(0, ...pcts);
  const lo = Math.floor(min / 5) * 5;
  const hi = Math.ceil(max / 5) * 5;
  const bottom = Math.min(lo, -5);
  const top = Math.max(hi, 5);
  const ticks: number[] = [];
  for (let v = bottom; v <= top; v += 5) ticks.push(v);
  return { ticks, bottom, top };
}

function chartGeometry(points: InceptionSeriesPoint[]) {
  const { bottom, top } = axisTicks(points);
  const span = top - bottom || 1;
  const plotW = W - AXIS_W - PAD_X;
  const plotH = H - PAD_Y * 2;
  const x = (i: number) =>
    points.length <= 1 ? AXIS_W + plotW / 2 : AXIS_W + PAD_X + (i / (points.length - 1)) * (plotW - PAD_X * 2);
  const y = (pct: number) => PAD_Y + ((top - pct) / span) * plotH;
  const zeroY = y(0);
  return {
    x,
    y,
    zeroY,
    line: points.map((p, i) => `${x(i).toFixed(2)},${y(p.pct).toFixed(2)}`).join(" "),
    area: `M ${x(0).toFixed(2)} ${zeroY.toFixed(2)} L ${points
      .map((p, i) => `${x(i).toFixed(2)},${y(p.pct).toFixed(2)}`)
      .join(" L ")} L ${x(points.length - 1).toFixed(2)} ${zeroY.toFixed(2)} Z`,
    lastX: x(points.length - 1),
    lastY: y(points[points.length - 1]?.pct ?? 0),
  };
}

/**
 * ONE simple graph per investment: how much it has grown since the day the
 * user deposited, in percent and in SOL. Built only from real observations
 * (deposit -> daily snapshots -> live value); nothing is projected and no APY
 * is shown. The live point moves with the app's 3-second balance refresh.
 *
 * Layout: a left-side % axis (0%, ±5%, ±10% ...), the line, and word
 * annotations showing the date and the % up/down at the start and end.
 */
export function GrowthChart({ label, growth, emptyLabel, emptySuffix = " — deposit to see your growth." }: GrowthChartProps) {
  if (growth.currentSol <= 0) {
    return (
      <div className="rounded-xl border border-white/10 bg-white/[0.02] p-3 text-center text-[0.7rem] muted-text">
        {emptyLabel}{emptySuffix}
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
  const { ticks } = points.length ? axisTicks(points) : { ticks: [-5, 0, 5] };
  const sinceDate = measurable && growth.inceptionMs ? formatDateDMY(growth.inceptionMs) : null;
  const nowTs = growth.points.length ? growth.points[growth.points.length - 1].t : growth.inceptionMs ?? 0;
  const nowDate = nowTs ? formatDateDMY(nowTs) : "";
  const pctLabel = measurable ? formatGrowthPct(growth.growthPct) : "0.000%";

  return (
    <div className="rounded-xl border border-white/10 bg-white/[0.02] p-3 space-y-2">
      <div className="text-xs font-semibold text-foreground">{label}</div>

      <div className="flex items-end gap-3">
        <div className={`text-2xl font-semibold tabular-nums leading-none ${tone}`}>
          {pctLabel}
        </div>
        <div className={`pb-0.5 text-xs tabular-nums ${tone}`}>
          {measurable && growth.growthSol !== 0
            ? `${growth.growthSol > 0 ? "+" : ""}${growth.growthSol.toFixed(6).replace(/\.?0+$/, "")} SOL`
            : "0 SOL"}
        </div>
      </div>

      {geom ? (
        <svg
          viewBox={`0 0 ${W} ${H}`}
          preserveAspectRatio="none"
          className="h-16 w-full"
          role="img"
          aria-label={`${label} growth since deposit ${pctLabel}`}
        >
          {/* left % axis */}
          {ticks.map((t) => (
            <g key={t}>
              <text
                x={AXIS_W - 2}
                y={geom.y(t) + 2}
                textAnchor="end"
                fontSize="6"
                fill="#94a3b8"
                opacity={t === 0 ? 0.9 : 0.6}
              >
                {t}%
              </text>
              {t === 0 && (
                <line
                  x1={AXIS_W}
                  y1={geom.y(t)}
                  x2={W}
                  y2={geom.y(t)}
                  stroke="#ffffff"
                  strokeOpacity="0.15"
                  strokeDasharray="2 3"
                />
              )}
            </g>
          ))}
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
          {/* word annotations */}
          <text x={AXIS_W + 2} y={H - 2} fontSize="6" fill="#94a3b8">
            {sinceDate} · 0%
          </text>
          <text x={W - 2} y={geom.lastY - 3} textAnchor="end" fontSize="6" fill={stroke}>
            {nowDate} · {pctLabel}
          </text>
        </svg>
      ) : (
        <div className="flex h-16 items-center">
          <div className="h-px w-full border-t border-dashed border-white/15" />
        </div>
      )}

      <div className="text-[0.62rem] muted-text">
        {sinceDate
          ? `You put in ${growth.investedSol?.toFixed(4)} SOL on ${sinceDate} · worth ${growth.currentSol.toFixed(6)} SOL now.`
          : "Showing 0 until there is a real deposit to measure from."}
      </div>
      <div className="text-[0.58rem] muted-text italic">
        Up = growing, down = losing. Updates as your balance changes.
      </div>
    </div>
  );
}
