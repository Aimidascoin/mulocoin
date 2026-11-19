import { describe, expect, it } from "vitest";
import { rateGrowthPoints, type RateBaselines } from "@/lib/staking/rate-growth";

const baselines: RateBaselines = {
  day: { rate: 1.0, at: 1_000, pct: 10 },
  week: { rate: 0.99, at: 2_000, pct: 5 },
  month: { rate: 0.95, at: 3_000, pct: 2 },
  year: { rate: 0.9, at: 4_000, pct: -3 },
};

describe("rateGrowthPoints", () => {
  it("uses the real measured percentage for every horizon", () => {
    const points = rateGrowthPoints({ baselines, balanceSol: 0.18 });
    expect(points.map((p) => p.status)).toEqual(["real", "real", "real", "real"]);
    expect(points.map((p) => p.pct)).toEqual([10, 5, 2, -3]);
    expect(points.every((p) => p.needDays === 0)).toBe(true);
  });

  it("keeps a decline negative in both percentage and SOL", () => {
    const points = rateGrowthPoints({ baselines, balanceSol: 0.18 });
    expect(points[3].pct).toBeLessThan(0);
    expect(points[3].sol).toBeLessThan(0);
    expect(points[3].baseAt).toBe(4_000);
  });

  it("derives the SOL label from the same measured percentage", () => {
    const points = rateGrowthPoints({ baselines, balanceSol: 0.18 });
    expect(points[0].sol).toBeCloseTo(0.18 - 0.18 / 1.1, 8);
    expect(points[0].baseSol).toBeCloseTo(0.18 / 1.1, 8);
  });

  it("keeps missing horizons pending instead of inventing growth", () => {
    const points = rateGrowthPoints({
      baselines: { day: baselines.day },
      balanceSol: 0.18,
    });
    expect(points[0].status).toBe("real");
    expect(points.slice(1).every((p) => p.status === "pending")).toBe(true);
    expect(points[1].needDays).toBe(7);
    expect(points[3].needDays).toBe(365);
  });

  it("does not invent growth when the API returned nothing", () => {
    const points = rateGrowthPoints({ baselines: null, balanceSol: 0.18 });
    expect(points.every((p) => p.status === "pending" && p.pct === 0)).toBe(true);
  });
});
