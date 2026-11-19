// Personal growth from the moment the user actually deposited — not from a
// token's historical exchange-rate windows. Every number here is measured from
// real inputs: verified on-chain deposits, real daily balance snapshots, and
// the live on-chain SOL value. Nothing is projected and no APY is involved.

import { basisLooksStale } from "@/lib/staking/growth";

export interface InceptionSeriesPoint {
  /** Epoch ms of the real observation. */
  t: number;
  /** Real SOL-equivalent value at that observation. */
  sol: number;
  /** Real growth vs. the deposit baseline, in percent. */
  pct: number;
}

export interface InceptionGrowthInput {
  /** Verified on-chain deposits, any order. Authoritative when consistent. */
  deposits: ReadonlyArray<{ blockTimeMs: number; depositedSol: number }>;
  /** Saved local cost basis, used only when on-chain history is missing/incomplete. */
  basis: { initialSol: number; date: number } | null;
  /** Real daily balance snapshots, ascending, from this browser. */
  snapshots: ReadonlyArray<{ t: number; sol: number }>;
  /** Live SOL-equivalent value, refreshed by the app every 3 seconds. */
  currentSol: number;
  now?: number;
}

export interface WindowGrowth {
  /** Window length in days. */
  days: number;
  /** Plain label, e.g. "3 days", "1 week". */
  label: string;
  /** True when real history covers this window. */
  available: boolean;
  /** Real % change over the window (0 when unavailable). */
  pct: number;
  /** Real SOL change over the window (0 when unavailable). */
  sol: number;
  /** Epoch ms of the baseline reading used. */
  fromDate: number | null;
  /** Days of history still missing (0 when available). */
  needDays: number;
}

export interface InceptionGrowth {
  /** What the user really put in, or null when no trustworthy record exists. */
  investedSol: number | null;
  /** When the (earliest) real deposit landed. */
  inceptionMs: number | null;
  currentSol: number;
  /** currentSol - investedSol, in SOL. Zero until growth is measurable. */
  growthSol: number;
  /** growthSol as a percentage of the deposit. Zero until measurable. */
  growthPct: number;
  /** One real line: deposit -> daily snapshots -> live value. */
  points: InceptionSeriesPoint[];
  /** False when there is no trustworthy deposit baseline; callers show 0. */
  measurable: boolean;
  /** Real growth over several windows, each honest about missing history. */
  windows: WindowGrowth[];
}

const DAY_MS = 86_400_000;

const WINDOWS: Array<{ days: number; label: string }> = [
  { days: 3, label: "3 days" },
  { days: 7, label: "1 week" },
  { days: 10, label: "10 days" },
  { days: 30, label: "1 month" },
  { days: 90, label: "3 months" },
];

function empty(currentSol: number): InceptionGrowth {
  return {
    investedSol: null,
    inceptionMs: null,
    currentSol,
    growthSol: 0,
    growthPct: 0,
    points: [],
    measurable: false,
    windows: WINDOWS.map((w) => ({
      days: w.days,
      label: w.label,
      available: false,
      pct: 0,
      sol: 0,
      fromDate: null,
      needDays: w.days,
    })),
  };
}

function windowGrowth(
  points: InceptionSeriesPoint[],
  liveSol: number,
  days: number,
  label: string,
  now: number
): WindowGrowth {
  if (points.length < 2) {
    return { days, label, available: false, pct: 0, sol: 0, fromDate: null, needDays: days };
  }
  const target = now - days * DAY_MS;
  // Need real history reaching back to the target (with a small tolerance).
  const earliest = points[0].t;
  if (earliest > target + 1.5 * DAY_MS) {
    const needDays = Math.max(1, Math.ceil((earliest - target) / DAY_MS));
    return { days, label, available: false, pct: 0, sol: 0, fromDate: null, needDays };
  }
  // Baseline = observation closest to target, preferring one at or before it.
  let baseline = points[0];
  for (const p of points) {
    if (p.t <= target && Math.abs(p.t - target) <= Math.abs(baseline.t - target)) {
      baseline = p;
    }
  }
  // If no point is at/before target, take the earliest.
  if (baseline.t > target) baseline = points[0];
  if (baseline.sol <= 0) {
    return { days, label, available: false, pct: 0, sol: 0, fromDate: null, needDays: days };
  }
  const sol = Number((liveSol - baseline.sol).toFixed(12));
  const pct = Number(((sol / baseline.sol) * 100).toFixed(6));
  return { days, label, available: true, pct, sol, fromDate: baseline.t, needDays: 0 };
}

function formatDateDMY(ms: number): string {
  const d = new Date(ms);
  const dd = String(d.getDate()).padStart(2, "0");
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const yyyy = d.getFullYear();
  return `${dd}/${mm}/${yyyy}`;
}

export { formatDateDMY };

/**
 * Measure one investment's growth from its real deposit to now.
 *
 * A sum of on-chain deposits that disagrees with the live balance by more than
 * ~25% is treated as incomplete history (missing older transactions or a
 * partial exit) rather than a real +100% gain — the exact stale-basis trap that
 * made a 0.18 SOL position look like it earned 100% on a 0.09 SOL record.
 */
export function buildInceptionGrowth({
  deposits,
  basis,
  snapshots,
  currentSol,
  now = Date.now(),
}: InceptionGrowthInput): InceptionGrowth {
  if (!Number.isFinite(currentSol) || currentSol <= 0) return empty(0);

  const validDeposits = deposits.filter(
    (d) =>
      d &&
      Number.isFinite(d.depositedSol) &&
      d.depositedSol > 0 &&
      Number.isFinite(d.blockTimeMs) &&
      d.blockTimeMs > 0
  );
  const depositSol = validDeposits.length
    ? validDeposits.reduce((sum, d) => sum + d.depositedSol, 0)
    : null;
  const depositAt = validDeposits.length
    ? Math.min(...validDeposits.map((d) => d.blockTimeMs))
    : null;

  const depositUsable =
    depositSol !== null && depositAt !== null && !basisLooksStale(depositSol, currentSol);
  const basisUsable =
    basis !== null &&
    Number.isFinite(basis.initialSol) &&
    basis.initialSol > 0 &&
    Number.isFinite(basis.date) &&
    basis.date > 0 &&
    !basisLooksStale(basis.initialSol, currentSol);

  let investedSol: number;
  let inceptionMs: number;
  if (depositUsable && depositSol !== null && depositAt !== null) {
    investedSol = depositSol;
    inceptionMs = depositAt;
  } else if (basisUsable && basis) {
    investedSol = basis.initialSol;
    inceptionMs = basis.date;
  } else {
    // No trustworthy baseline: show zero, never a fabricated percentage.
    return empty(currentSol);
  }

  const growthSol = Number((currentSol - investedSol).toFixed(12));
  const growthPct = Number(((growthSol / investedSol) * 100).toFixed(6));

  // One real series: the deposit (0%), then real daily readings strictly after
  // it, then the live point. Nothing is interpolated into the future.
  const points: InceptionSeriesPoint[] = [
    { t: inceptionMs, sol: investedSol, pct: 0 },
  ];
  const realSnapshots = snapshots
    .filter(
      (s) =>
        s &&
        Number.isFinite(s.t) &&
        s.t > inceptionMs &&
        s.t < now &&
        Number.isFinite(s.sol) &&
        s.sol > 0
    )
    .sort((a, b) => a.t - b.t);
  for (const s of realSnapshots) {
    points.push({
      t: s.t,
      sol: s.sol,
      pct: Number((((s.sol - investedSol) / investedSol) * 100).toFixed(6)),
    });
  }
  points.push({ t: now, sol: currentSol, pct: growthPct });

  // Keep long histories cheap to render without dropping the deposit start or
  // the live end.
  const capped = points.length > 120 ? [points[0], ...points.slice(-119)] : points;

  const windows = WINDOWS.map((w) =>
    windowGrowth(capped, currentSol, w.days, w.label, now)
  );

  return {
    investedSol,
    inceptionMs,
    currentSol,
    growthSol,
    growthPct,
    points: capped,
    measurable: true,
    windows,
  };
}

/** Plain-English sentences describing what is happening with the investment. */
export function narrateGrowth(label: string, growth: InceptionGrowth): string[] {
  const out: string[] = [];
  if (!growth.measurable || growth.inceptionMs === null || growth.investedSol === null) {
    out.push(`${label}: no deposit record yet, so growth cannot be measured.`);
    return out;
  }
  const since = formatDateDMY(growth.inceptionMs);
  const direction = growth.growthPct > 0 ? "up" : growth.growthPct < 0 ? "down" : "flat";
  if (growth.growthPct === 0) {
    out.push(
      `${label}: no movement yet since ${since} — still ${formatSolShort2(growth.investedSol)} invested, worth ${formatSolShort2(
        growth.currentSol
      )} now.`
    );
  } else {
    out.push(
      `${label}: your investment went ${direction} ${formatPct(Math.abs(growth.growthPct))} since ${since} ` +
        `(${growth.growthSol > 0 ? "+" : ""}${formatSolShort2(growth.growthSol)} SOL).`
    );
  }
  for (const w of growth.windows) {
    if (!w.available) {
      out.push(`${label}: not enough history for the last ${w.label} (need ${w.needDays} more day${w.needDays === 1 ? "" : "s"}).`);
      continue;
    }
    const dir = w.pct > 0 ? "up" : w.pct < 0 ? "down" : "flat";
    const pctStr = formatPct(Math.abs(w.pct));
    if (w.pct === 0) {
      out.push(`${label}: flat over the last ${w.label}.`);
    } else {
      out.push(`${label}: ${dir} ${pctStr} over the last ${w.label} (${w.sol > 0 ? "+" : ""}${formatSolShort2(w.sol)} SOL).`);
    }
  }
  return out;
}

// Tiny local formatters to avoid circular imports with formatting.ts edge cases.
function formatSolShort2(value: number): string {
  const abs = Math.abs(value);
  let digits = 6;
  if (abs >= 0.01) digits = 4;
  else if (abs >= 0.001) digits = 6;
  else if (abs >= 0.000001) digits = 9;
  return `${value.toFixed(digits).replace(/\.?0+$/, "")} SOL`;
}

function formatPct(value: number): string {
  const abs = Math.abs(value);
  const digits = abs >= 1 ? 2 : abs >= 0.01 ? 3 : 4;
  return `${value.toFixed(digits)}%`;
}
