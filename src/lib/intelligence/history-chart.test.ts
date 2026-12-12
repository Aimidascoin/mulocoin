import { describe, expect, it } from "vitest";

import { sparklineDomain, sparklinePoints } from "./history-chart";

describe("sparklinePoints", () => {
  it("returns empty for no valid points", () => {
    expect(sparklinePoints([])).toEqual([]);
    expect(
      sparklinePoints([{ timestamp: Number.NaN, score: 10 }])
    ).toEqual([]);
  });

  it("centers a single point", () => {
    const pts = sparklinePoints([{ timestamp: 1000, score: 50 }]);
    expect(pts).toEqual([{ x: 50, y: 16 }]);
  });

  it("maps endpoints to box edges and inverts the score axis", () => {
    const pts = sparklinePoints([
      { timestamp: 0, score: 0 },
      { timestamp: 100, score: 100 },
    ]);
    // default box 100x32, padding 2 -> inner 96x28
    expect(pts[0]).toEqual({ x: 2, y: 30 });
    expect(pts[1]).toEqual({ x: 98, y: 2 });
  });

  it("sorts by timestamp before mapping", () => {
    const pts = sparklinePoints([
      { timestamp: 100, score: 100 },
      { timestamp: 0, score: 0 },
    ]);
    expect(pts[0].x).toBeLessThan(pts[1].x);
    expect(pts[0].y).toBeGreaterThan(pts[1].y);
  });

  it("spreads evenly by index when timestamps coincide", () => {
    const pts = sparklinePoints([
      { timestamp: 5, score: 10 },
      { timestamp: 5, score: 20 },
      { timestamp: 5, score: 30 },
    ]);
    expect(pts.map((p) => p.x)).toEqual([2, 50, 98]);
  });

  it("centers flat scores vertically", () => {
    const pts = sparklinePoints([
      { timestamp: 0, score: 80 },
      { timestamp: 100, score: 80 },
    ]);
    expect(pts.every((p) => p.y === 16)).toBe(true);
  });
});

describe("sparklineDomain", () => {
  it("reports min/max/count and null when empty", () => {
    expect(sparklineDomain([])).toBeNull();
    expect(
      sparklineDomain([
        { timestamp: 0, score: 42.5 },
        { timestamp: 1, score: 90 },
        { timestamp: 2, score: 10 },
      ])
    ).toEqual({ min: 10, max: 90, count: 3 });
  });
});
