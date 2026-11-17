import { describe, expect, it } from "vitest";
import {
  GROWTH_HORIZONS,
  breakEvenDays,
  exitCostSol,
  formatGrowthPct,
  formatGrowthSol,
  growthBarFraction,
  growthScale,
  projectGrowth,
} from "./growth";

describe("staking growth projections", () => {
  it("exposes day / week / month / year in order", () => {
    expect(GROWTH_HORIZONS.map((h) => h.id)).toEqual(["day", "week", "month", "year"]);
    expect(GROWTH_HORIZONS.map((h) => h.label)).toEqual(["Day", "Week", "Month", "Year"]);
  });

  it("projects each horizon from the net APY", () => {
    const points = projectGrowth({ netApyPct: 7.29 });

    expect(points[3].pct).toBeCloseTo(7.29, 6);
    expect(points[2].pct).toBeCloseTo(7.29 / 12, 6);
    expect(points[1].pct).toBeCloseTo(7.29 / (365 / 7), 5);
    expect(points[0].pct).toBeCloseTo(7.29 / 365, 5);
  });

  it("keeps a month equal to one twelfth of a year", () => {
    const month = projectGrowth({ netApyPct: 6.98 })[2];
    const year = projectGrowth({ netApyPct: 6.98 })[3];

    expect(month.pct).toBeCloseTo(year.pct / 12, 6);
  });

  it("converts each horizon to SOL on the given balance", () => {
    const points = projectGrowth({ netApyPct: 7.29, balanceSol: 0.09 });

    expect(points[0].sol).toBeCloseTo((0.09 * (7.29 / 365)) / 100, 8);
    expect(points[3].sol).toBeCloseTo(0.006561, 9);
    expect(points[2].sol).toBeCloseTo(0.006561 / 12, 9);
  });

  it("preserves a negative yield so it can render as a decline", () => {
    const points = projectGrowth({ netApyPct: -3, balanceSol: 1 });

    for (const point of points) {
      expect(point.pct).toBeLessThan(0);
      expect(point.sol).toBeLessThan(0);
    }
    expect(points[3].pct).toBeCloseTo(-3, 6);
  });

  it("collapses unusable input to zero instead of NaN", () => {
    for (const input of [
      { netApyPct: Number.NaN },
      { netApyPct: Infinity },
      { netApyPct: 0, balanceSol: Number.NaN },
    ]) {
      const points = projectGrowth(input);
      expect(points).toHaveLength(4);
      for (const point of points) {
        expect(point.pct).toBe(0);
        expect(point.sol).toBe(0);
        expect(Number.isNaN(point.pct)).toBe(false);
      }
    }
  });

  it("never treats a negative balance as a negative position", () => {
    const points = projectGrowth({ netApyPct: 7.29, balanceSol: -5 });
    expect(points.every((p) => p.sol === 0)).toBe(true);
    expect(points[3].pct).toBeCloseTo(7.29, 6);
  });

  it("scales bars by the largest absolute value and never divides by zero", () => {
    expect(growthScale(projectGrowth({ netApyPct: 7.29 }))).toBeCloseTo(7.29, 6);
    expect(growthScale(projectGrowth({ netApyPct: -7.29 }))).toBeCloseTo(7.29, 6);
    expect(growthScale(projectGrowth({ netApyPct: 0 }))).toBe(1);
  });

  it("keeps short horizons visible with a square-root bar fraction", () => {
    expect(growthBarFraction(7.29, 7.29)).toBeCloseTo(1, 9);
    expect(growthBarFraction(7.29 / 365, 7.29)).toBeCloseTo(Math.sqrt(1 / 365), 9);
    expect(growthBarFraction(7.29 / 12, 7.29)).toBeCloseTo(Math.sqrt(1 / 12), 9);
    expect(growthBarFraction(0, 7.29)).toBe(0);
    expect(growthBarFraction(1, 0)).toBe(0);
    expect(growthBarFraction(Number.NaN, 7.29)).toBe(0);
  });

  it("labels percentages with enough precision to read a day", () => {
    expect(formatGrowthPct(7.29)).toBe("+7.29%");
    expect(formatGrowthPct(0.6075)).toBe("+0.608%");
    expect(formatGrowthPct(0.1398)).toBe("+0.140%");
    expect(formatGrowthPct(0.01997)).toBe("+0.020%");
    expect(formatGrowthPct(-0.1)).toBe("-0.100%");
    expect(formatGrowthPct(0)).toBe("0.000%");
    expect(formatGrowthPct(Number.NaN)).toBe("—");
  });

  it("labels SOL profit without repeating the unit", () => {
    expect(formatGrowthSol(0.006561)).toBe("0.006561");
    expect(formatGrowthSol(0.000017975)).toBe("0.000017975");
    expect(formatGrowthSol(1.2)).toBe("1.2");
    expect(formatGrowthSol(-0.00009)).toBe("-0.00009");
    expect(formatGrowthSol(0)).toBe("0");
    expect(formatGrowthSol(Number.NaN)).toBe("—");
  });

  it("prices an exit from the position and the provider fee", () => {
    expect(exitCostSol(0.09, 0.1)).toBeCloseTo(0.00009, 9);
    expect(exitCostSol(0.09, 0.2)).toBeCloseTo(0.00018, 9);
    expect(exitCostSol(0, 0.1)).toBe(0);
    expect(exitCostSol(0.09, 0)).toBe(0);
    expect(exitCostSol(Number.NaN, 0.1)).toBe(0);
  });

  it("states when yield covers the exit cost", () => {
    // 0.09 SOL at 7.29% earns ~0.000018 SOL/day; a 0.1% exit costs 0.00009 SOL.
    expect(breakEvenDays({ positionSol: 0.09, netApyPct: 7.29, costSol: 0.00009 })).toBeCloseTo(5.0, 0);
    // Including the 0.00148844 SOL rent pushes break-even out to ~88 days.
    expect(
      breakEvenDays({ positionSol: 0.09, netApyPct: 7.29, costSol: 0.00009 + 0.00149844 })
    ).toBeCloseTo(88.4, 0);
  });

  it("scales break-even with size, not with cents", () => {
    const small = breakEvenDays({ positionSol: 0.09, netApyPct: 7.29, costSol: 0.001 });
    const large = breakEvenDays({ positionSol: 9, netApyPct: 7.29, costSol: 0.1 });
    // Both are 0.1%-ish costs, so time to recover is the same.
    expect(small).toBeCloseTo(large!, 1);
  });

  it("refuses to invent a break-even without a position or a yield", () => {
    expect(breakEvenDays({ positionSol: 0, netApyPct: 7.29, costSol: 1 })).toBeNull();
    expect(breakEvenDays({ positionSol: 1, netApyPct: 0, costSol: 1 })).toBeNull();
    expect(breakEvenDays({ positionSol: 1, netApyPct: 7.29, costSol: 0 })).toBe(0);
    expect(breakEvenDays({ positionSol: 1, netApyPct: 7.29, costSol: Number.NaN })).toBe(0);
  });
});
