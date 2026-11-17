import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { recordGrowthSnapshot, readGrowthSnapshots, realGrowth } from "./growth-history";

const DAY = 86_400_000;
const NOW = Date.UTC(2026, 10, 17, 12, 0, 0);

function memoryStorage() {
  const map = new Map<string, string>();
  return {
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => {
      map.set(k, v);
    },
    removeItem: (k: string) => {
      map.delete(k);
    },
    clear: () => map.clear(),
  };
}

describe("growth history", () => {
  beforeEach(() => {
    vi.stubGlobal("window", { localStorage: memoryStorage() });
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("records one snapshot per calendar day and ignores repeat reads that day", () => {
    const key = "wallet:marinade";
    expect(recordGrowthSnapshot(key, 0.09, NOW)).toHaveLength(1);
    // The 3-second refresh must not add rows or move the day's baseline.
    expect(recordGrowthSnapshot(key, 0.091, NOW + 3_000)).toHaveLength(1);
    expect(recordGrowthSnapshot(key, 0.095, NOW + DAY)).toHaveLength(2);
    expect(readGrowthSnapshots(key).map((s) => s.sol)).toEqual([0.09, 0.095]);
  });

  it("ignores unusable balances instead of inventing a snapshot", () => {
    expect(recordGrowthSnapshot("k", 0, NOW)).toEqual([]);
    expect(recordGrowthSnapshot("k", Number.NaN, NOW)).toEqual([]);
    expect(readGrowthSnapshots("k")).toEqual([]);
  });

  it("locks every horizon when there is no real history", () => {
    const points = realGrowth({ key: "k", currentSol: 0.09, snapshots: [], now: NOW });

    expect(points.every((p) => p.status === "pending")).toBe(true);
    expect(points.map((p) => p.needDays)).toEqual([1, 7, 31, 365]);
    expect(points.every((p) => p.pct === 0 && p.sol === 0)).toBe(true);
  });

  it("never projects a number for a deposit made today", () => {
    const points = realGrowth({
      key: "k",
      currentSol: 0.09,
      snapshots: [{ t: NOW - 0.1 * DAY, sol: 0.18 }],
      now: NOW,
    });

    expect(points.every((p) => p.status === "pending")).toBe(true);
    expect(points.every((p) => p.pct === 0 && p.sol === 0)).toBe(true);
  });

  it("shows a real day change only once a day of snapshots exists", () => {
    const snapshots = [
      { t: NOW - DAY, sol: 0.09 },
      { t: NOW, sol: 0.090018 },
    ];
    const points = realGrowth({
      key: "k",
      currentSol: 0.090018,
      snapshots,
      now: NOW,
    });

    expect(points[0].status).toBe("real");
    expect(points[0].pct).toBeCloseTo(0.02, 6);
    expect(points[0].sol).toBeCloseTo(0.000018, 9);
    expect(points[0].baseSol).toBe(0.09);
    // Week/month/year are still locked with the remaining real time.
    expect(points[1].status).toBe("pending");
    expect(points[1].needDays).toBe(6);
    expect(points[2].status).toBe("pending");
    expect(points[3].status).toBe("pending");
  });

  it("unlocks the month bar after a month of real history and reports a real delta", () => {
    const points = realGrowth({
      key: "k",
      currentSol: 0.0909,
      snapshots: [{ t: NOW - 31 * DAY, sol: 0.09 }],
      now: NOW,
    });

    expect(points[2].status).toBe("real");
    expect(points[2].pct).toBeCloseTo(1, 6);
    expect(points[2].sol).toBeCloseTo(0.0009, 9);
    expect(points[3].status).toBe("pending");
    expect(points[3].needDays).toBe(334);
  });

  it("reads snapshots from local storage when none are passed in", () => {
    recordGrowthSnapshot("wallet:jito", 0.09, NOW - DAY);

    const points = realGrowth({ key: "wallet:jito", currentSol: 0.090018, now: NOW });
    expect(points[0].status).toBe("real");
    expect(points[0].sol).toBeCloseTo(0.000018, 9);
  });

  it("renders a real decline as negative values", () => {
    const points = realGrowth({
      key: "k",
      currentSol: 0.089,
      snapshots: [{ t: NOW - DAY, sol: 0.09 }],
      now: NOW,
    });

    expect(points[0].status).toBe("real");
    expect(points[0].pct).toBeLessThan(0);
    expect(points[0].sol).toBeLessThan(0);
  });
});
