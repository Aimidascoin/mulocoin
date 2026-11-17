// Real growth readings built from daily SOL-balance snapshots stored in this
// browser. No APY projections, no simulation: a horizon only shows a value once
// an actual snapshot exists for that window. Until then it stays locked and
// says how much real history is still needed.
//
// Snapshots are best-effort local conveniences. If storage is unavailable the
// chart simply has no history and every horizon reads as pending.

import { GROWTH_HORIZONS, type GrowthPoint } from "./growth";

const STORE_KEY = "solminer:growth-snapshots:v1";
const DAY_MS = 86_400_000;
/** A daily read can land either side of the exact window boundary. */
const MATCH_TOLERANCE_MS = 2 * DAY_MS;

export interface GrowthSnapshot {
  /** Epoch milliseconds when the balance was really read. */
  t: number;
  /** Real SOL-equivalent balance at that moment. */
  sol: number;
}

type SnapshotStore = Record<string, GrowthSnapshot[]>;

function dayKey(t: number): string {
  return new Date(t).toISOString().slice(0, 10);
}

function readStore(): SnapshotStore {
  if (typeof window === "undefined") return {};
  try {
    const raw = window.localStorage.getItem(STORE_KEY);
    if (!raw) return {};
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return {};
    return parsed as SnapshotStore;
  } catch {
    return {};
  }
}

function writeStore(store: SnapshotStore): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(STORE_KEY, JSON.stringify(store));
  } catch {
    // Full or disabled storage: readings stay pending rather than inventing data.
  }
}

function validSnapshots(list: unknown): GrowthSnapshot[] {
  if (!Array.isArray(list)) return [];
  return list
    .filter(
      (s): s is GrowthSnapshot =>
        !!s &&
        typeof s.t === "number" &&
        Number.isFinite(s.t) &&
        typeof s.sol === "number" &&
        Number.isFinite(s.sol) &&
        s.sol > 0
    )
    .sort((a, b) => a.t - b.t);
}

export function readGrowthSnapshots(key: string): GrowthSnapshot[] {
  return validSnapshots(readStore()[key]);
}

/**
 * Keep exactly one snapshot per calendar day. The first real read of the day
 * wins, so the 3-second refresh never hammers localStorage and a baseline
 * cannot drift as the live balance wobbles.
 */
export function recordGrowthSnapshot(
  key: string,
  sol: number,
  now = Date.now()
): GrowthSnapshot[] {
  const existing = readGrowthSnapshots(key);
  if (!key || !Number.isFinite(sol) || sol <= 0) return existing;

  const today = dayKey(now);
  if (existing.some((s) => dayKey(s.t) === today)) return existing;

  const next = [...existing, { t: now, sol }].sort((a, b) => a.t - b.t);
  const store = readStore();
  store[key] = next;
  writeStore(store);
  return next;
}

export interface RealGrowthInput {
  /** Wallet-scoped pathway key, e.g. "pubkey:marinade". */
  key: string;
  /** Current live SOL-equivalent balance. */
  currentSol: number;
  now?: number;
  snapshots?: GrowthSnapshot[];
}

/**
 * Build the four horizon points from measured snapshots only.
 *
 * A point is "real" only when a snapshot exists at or before the window start
 * and enough actual time has elapsed. Otherwise it is "pending" with the whole
 * days still needed, never a projected number.
 */
export function realGrowth({
  key,
  currentSol,
  now = Date.now(),
  snapshots,
}: RealGrowthInput): GrowthPoint[] {
  const recorded = snapshots ?? readGrowthSnapshots(key);
  const earliest = recorded[0];
  const live = Number.isFinite(currentSol) && currentSol > 0 ? currentSol : 0;

  return GROWTH_HORIZONS.map((horizon) => {
    const availableDays = earliest ? Math.max(0, (now - earliest.t) / DAY_MS) : 0;

    if (!earliest || live <= 0 || availableDays + 0.5 < horizon.days) {
      return {
        ...horizon,
        pct: 0,
        sol: 0,
        status: "pending" as const,
        needDays: Math.ceil(Math.max(0, horizon.days - availableDays)),
      };
    }

    const target = now - horizon.days * DAY_MS;
    // Prefer the newest snapshot at or before the window start. Only fall back
    // to one recorded slightly late when there is no snapshot on time — never
    // let today's read become the baseline for a past window.
    const baseline =
      [...recorded].reverse().find((s) => s.t <= target) ??
      recorded.find((s) => s.t <= target + MATCH_TOLERANCE_MS) ??
      earliest;
    const deltaSol = live - baseline.sol;
    const pct = baseline.sol > 0 ? (deltaSol / baseline.sol) * 100 : 0;

    return {
      ...horizon,
      pct: Number(pct.toFixed(6)),
      sol: Number(deltaSol.toFixed(12)),
      status: "real" as const,
      needDays: 0,
      baseSol: baseline.sol,
      baseAt: baseline.t,
    };
  });
}
