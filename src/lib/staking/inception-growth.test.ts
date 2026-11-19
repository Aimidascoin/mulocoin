import { describe, expect, it } from "vitest";
import { buildInceptionGrowth } from "@/lib/staking/inception-growth";

const DAY = 86_400_000;
const NOW = 1_800_000_000_000;

describe("buildInceptionGrowth", () => {
  it("measures real growth from the earliest on-chain deposit", () => {
    const result = buildInceptionGrowth({
      deposits: [
        { blockTimeMs: NOW - 2 * DAY, depositedSol: 0.09 },
        { blockTimeMs: NOW - DAY, depositedSol: 0.09 },
      ],
      basis: null,
      snapshots: [{ t: NOW - DAY, sol: 0.18 }],
      currentSol: 0.1802,
      now: NOW,
    });

    expect(result.measurable).toBe(true);
    expect(result.investedSol).toBeCloseTo(0.18, 9);
    expect(result.inceptionMs).toBe(NOW - 2 * DAY);
    expect(result.growthSol).toBeCloseTo(0.0002, 9);
    expect(result.growthPct).toBeCloseTo((0.0002 / 0.18) * 100, 4);
  });

  it("starts the series at the deposit (0%) and ends at the live value", () => {
    const result = buildInceptionGrowth({
      deposits: [{ blockTimeMs: NOW - 3 * DAY, depositedSol: 0.1 }],
      basis: null,
      snapshots: [
        { t: NOW - 2 * DAY, sol: 0.1001 },
        { t: NOW - DAY, sol: 0.1002 },
      ],
      currentSol: 0.1003,
      now: NOW,
    });

    expect(result.points).toHaveLength(4);
    expect(result.points[0]).toEqual({ t: NOW - 3 * DAY, sol: 0.1, pct: 0 });
    expect(result.points[result.points.length - 1].t).toBe(NOW);
    expect(result.points[result.points.length - 1].sol).toBeCloseTo(0.1003, 9);
    expect(result.points[2].pct).toBeCloseTo((0.0002 / 0.1) * 100, 4);
  });

  it("ignores snapshots from before the deposit (no pre-investment history)", () => {
    const result = buildInceptionGrowth({
      deposits: [{ blockTimeMs: NOW - DAY, depositedSol: 0.1 }],
      basis: null,
      snapshots: [
        { t: NOW - 30 * DAY, sol: 0.09 },
        { t: NOW - DAY / 2, sol: 0.10005 },
      ],
      currentSol: 0.1001,
      now: NOW,
    });

    expect(result.points.map((p) => p.t)).toEqual([NOW - DAY, NOW - DAY / 2, NOW]);
    expect(result.points.every((p) => p.t >= NOW - DAY)).toBe(true);
  });

  it("falls back to the saved basis when there are no on-chain deposits", () => {
    const result = buildInceptionGrowth({
      deposits: [],
      basis: { initialSol: 0.5, date: NOW - 5 * DAY },
      snapshots: [],
      currentSol: 0.5005,
      now: NOW,
    });

    expect(result.measurable).toBe(true);
    expect(result.investedSol).toBe(0.5);
    expect(result.inceptionMs).toBe(NOW - 5 * DAY);
    expect(result.growthPct).toBeCloseTo(0.1, 4);
  });

  it("refuses a stale deposit sum instead of inventing a +100% gain", () => {
    // Two 0.09 deposits really total 0.18, but a naive saved basis of 0.09
    // against a 0.18 balance would look like +100%. Incomplete on-chain history
    // that disagrees with the live balance must not become fake growth.
    const result = buildInceptionGrowth({
      deposits: [{ blockTimeMs: NOW - DAY, depositedSol: 0.09 }],
      basis: { initialSol: 0.09, date: NOW - DAY },
      snapshots: [],
      currentSol: 0.18,
      now: NOW,
    });

    expect(result.measurable).toBe(false);
    expect(result.growthPct).toBe(0);
    expect(result.growthSol).toBe(0);
    expect(result.points).toEqual([]);
  });

  it("uses a consistent saved basis when the stale on-chain sum is incomplete", () => {
    const result = buildInceptionGrowth({
      deposits: [{ blockTimeMs: NOW - DAY, depositedSol: 0.5 }],
      basis: { initialSol: 1, date: NOW - 2 * DAY },
      snapshots: [],
      currentSol: 1.01,
      now: NOW,
    });

    expect(result.measurable).toBe(true);
    expect(result.investedSol).toBe(1);
    expect(result.growthPct).toBeCloseTo(1, 4);
  });

  it("is not measurable with no deposit and no basis", () => {
    const result = buildInceptionGrowth({
      deposits: [],
      basis: null,
      snapshots: [{ t: NOW - DAY, sol: 0.1 }],
      currentSol: 0.1,
      now: NOW,
    });

    expect(result.measurable).toBe(false);
    expect(result.investedSol).toBeNull();
    expect(result.growthPct).toBe(0);
  });

  it("is not measurable without a live balance", () => {
    const result = buildInceptionGrowth({
      deposits: [{ blockTimeMs: NOW - DAY, depositedSol: 0.1 }],
      basis: null,
      snapshots: [],
      currentSol: 0,
      now: NOW,
    });

    expect(result.measurable).toBe(false);
    expect(result.points).toEqual([]);
  });

  it("reports a real decline as a negative percentage", () => {
    const result = buildInceptionGrowth({
      deposits: [{ blockTimeMs: NOW - DAY, depositedSol: 0.2 }],
      basis: null,
      snapshots: [],
      currentSol: 0.198,
      now: NOW,
    });

    expect(result.measurable).toBe(true);
    expect(result.growthSol).toBeLessThan(0);
    expect(result.growthPct).toBeLessThan(0);
  });
});
