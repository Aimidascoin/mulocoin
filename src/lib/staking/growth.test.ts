import { describe, expect, it } from "vitest";
import {
  GROWTH_HORIZONS,
  basisLooksStale,
  costCoverage,
  exitCostSol,
  formatGrowthPct,
  formatGrowthSol,
  growthBarFraction,
  growthScale,
  type GrowthPoint,
} from "./growth";

function point(overrides: Partial<GrowthPoint> = {}): GrowthPoint {
  return {
    ...GROWTH_HORIZONS[0],
    pct: 0,
    sol: 0,
    status: "real",
    needDays: 0,
    ...overrides,
  };
}

describe("staking growth helpers", () => {
  it("exposes day / week / month / year in order", () => {
    expect(GROWTH_HORIZONS.map((h) => h.id)).toEqual(["day", "week", "month", "year"]);
    expect(GROWTH_HORIZONS.map((h) => h.label)).toEqual(["Day", "Week", "Month", "Year"]);
  });

  it("scales bars by the largest absolute value and never divides by zero", () => {
    expect(growthScale([point({ pct: 7.29 }), point({ pct: 1 })])).toBeCloseTo(7.29, 6);
    expect(growthScale([point({ pct: -7.29 }), point({ pct: 1 })])).toBeCloseTo(7.29, 6);
    expect(growthScale([point()])).toBe(1);
  });

  it("keeps short horizons visible with a square-root bar fraction", () => {
    expect(growthBarFraction(7.29, 7.29)).toBeCloseTo(1, 9);
    expect(growthBarFraction(7.29 / 365, 7.29)).toBeCloseTo(Math.sqrt(1 / 365), 9);
    expect(growthBarFraction(7.29 / 12, 7.29)).toBeCloseTo(Math.sqrt(1 / 12), 9);
    expect(growthBarFraction(0, 7.29)).toBe(0);
    expect(growthBarFraction(1, 0)).toBe(0);
    expect(growthBarFraction(Number.NaN, 7.29)).toBe(0);
  });

  it("labels percentages with enough precision to read a small real change", () => {
    expect(formatGrowthPct(7.29)).toBe("+7.29%");
    expect(formatGrowthPct(0.6075)).toBe("+0.608%");
    expect(formatGrowthPct(0.01997)).toBe("+0.020%");
    expect(formatGrowthPct(-0.1)).toBe("-0.100%");
    expect(formatGrowthPct(0)).toBe("0.000%");
    expect(formatGrowthPct(Number.NaN)).toBe("—");
  });

  it("labels SOL changes without repeating the unit", () => {
    expect(formatGrowthSol(0.006561)).toBe("0.006561");
    expect(formatGrowthSol(0.000017975)).toBe("0.000017975");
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

  it("flags a deposit basis that staking yield cannot explain", () => {
    expect(basisLooksStale(0.18, 0.09)).toBe(true);
    expect(basisLooksStale(0.09, 0.0901)).toBe(false);
    expect(basisLooksStale(0, 0.09)).toBe(false);
    expect(basisLooksStale(0.09, 0)).toBe(false);
  });

  it("checks exit-fee coverage against the gain actually measured", () => {
    expect(costCoverage(0.0002, 0.00018)).toEqual({ covered: true, shortfallSol: 0 });
    expect(costCoverage(0.0001, 0.00018)).toEqual({ covered: false, shortfallSol: 0.00008 });
    expect(costCoverage(-0.09, 0.00018)?.shortfallSol).toBeCloseTo(0.09018, 9);
    expect(costCoverage(null, 0.00018)).toBeNull();
    expect(costCoverage(0.1, null)).toBeNull();
  });
});
