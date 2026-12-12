import { describe, expect, it } from "vitest";

import { computeCostTrend } from "./run-cost";

const at = (i: number) => 1_000_000 + i * 1000;
const sample = (i: number, durationMs: number) => ({ at: at(i), durationMs });

describe("computeCostTrend", () => {
  it("returns null with fewer than two samples", () => {
    expect(computeCostTrend([])).toBeNull();
    expect(computeCostTrend([sample(0, 100)])).toBeNull();
  });

  it("withholds the median until enough prior runs exist", () => {
    const trend = computeCostTrend([sample(0, 100), sample(1, 100), sample(2, 900)]);
    expect(trend).toEqual({
      latestDurationMs: 900,
      medianDurationMs: null,
      priorSamples: 2,
      ratio: null,
    });
  });

  it("computes the median of priors and the latest ratio (odd count)", () => {
    const trend = computeCostTrend([
      sample(0, 100),
      sample(1, 300),
      sample(2, 200),
      sample(3, 900),
    ]);
    expect(trend?.medianDurationMs).toBe(200);
    expect(trend?.priorSamples).toBe(3);
    expect(trend?.ratio).toBeCloseTo(4.5);
  });

  it("computes the median of priors (even count)", () => {
    const trend = computeCostTrend([
      sample(0, 100),
      sample(1, 200),
      sample(2, 300),
      sample(3, 400),
      sample(4, 250),
    ]);
    // priors [100,200,300,400] -> median 250; latest 250 -> ratio 1
    expect(trend?.medianDurationMs).toBe(250);
    expect(trend?.ratio).toBe(1);
  });

  it("treats the chronologically last sample as latest regardless of order", () => {
    const trend = computeCostTrend([
      sample(3, 900),
      sample(0, 100),
      sample(2, 200),
      sample(1, 300),
    ]);
    expect(trend?.latestDurationMs).toBe(900);
    expect(trend?.medianDurationMs).toBe(200);
  });

  it("returns a null ratio when the median is zero", () => {
    const trend = computeCostTrend([
      sample(0, 0),
      sample(1, 0),
      sample(2, 0),
      sample(3, 10),
    ]);
    expect(trend?.medianDurationMs).toBe(0);
    expect(trend?.ratio).toBeNull();
  });
});
