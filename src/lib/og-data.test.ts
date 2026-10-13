import { describe, expect, it } from "vitest";
import { toDailyShareData } from "@/lib/og-data";

const FULL = {
  priceUsd: 0.0000030367,
  priceSol: 0.0000000282439,
  curveSol: 0.15250025,
  curveTarget: 85,
  curvePct: 0.1794120588,
  holderCount: 4,
  confirmedTrades: 23,
  rugcheckScore: 100,
  rugcheckRisks: 0,
};

describe("daily share data", () => {
  it("formats live numbers for the card", () => {
    const d = toDailyShareData(FULL, new Date("2026-10-13T12:00:00Z"));
    expect(d.date).toBe("13 Oct 2026");
    expect(d.priceUsd).toBe("$0.00000304");
    expect(d.curvePct).toBeCloseTo(0.1794120588, 6);
    expect(d.curveLabel).toContain("0.18%");
    expect(d.curveLabel).toContain("0.15 / 85 SOL");
    expect(d.holders).toBe("4");
    expect(d.trades).toBe("23");
    expect(d.rugScore).toBe("100/100");
  });

  it("keeps missing data visible instead of inventing it", () => {
    const d = toDailyShareData(
      {
        priceUsd: null,
        priceSol: null,
        curveSol: null,
        curveTarget: null,
        curvePct: null,
        holderCount: null,
        confirmedTrades: null,
        rugcheckScore: null,
        rugcheckRisks: null,
      },
      new Date("2026-10-13T12:00:00Z")
    );
    expect(d.priceUsd).toBe("--");
    expect(d.priceSol).toBe("--");
    expect(d.curvePct).toBe(0);
    expect(d.curveLabel).toBe("Curve data pending");
    expect(d.holders).toBe("--");
    expect(d.rugScore).toBe("--");
  });
});
