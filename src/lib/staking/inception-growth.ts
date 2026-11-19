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
}

function empty(currentSol: number): InceptionGrowth {
  return {
    investedSol: null,
    inceptionMs: null,
    currentSol,
    growthSol: 0,
    growthPct: 0,
    points: [],
    measurable: false,
  };
}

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

  return {
    investedSol,
    inceptionMs,
    currentSol,
    growthSol,
    growthPct,
    points: capped,
    measurable: true,
  };
}
