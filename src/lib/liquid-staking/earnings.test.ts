import { describe, expect, it } from "vitest";
import {
  DAYS_PER_YEAR,
  MONTHS_PER_YEAR,
  WEEKS_PER_YEAR,
  earningsUsd,
  netApyPctForProvider,
  projectEarnings,
} from "./earnings";

const JITO_NET_APY = 7.29;

describe("projected liquid-staking earnings", () => {
  it("splits an annual yield into day / week / month / year", () => {
    const p = projectEarnings({ solEquivalent: 0.09, netApyPct: JITO_NET_APY });

    expect(p.eligible).toBe(true);
    expect(p.yearlySol).toBeCloseTo(0.006561, 9);
    expect(p.monthlySol).toBeCloseTo(0.006561 / MONTHS_PER_YEAR, 9);
    expect(p.weeklySol).toBeCloseTo(0.006561 / WEEKS_PER_YEAR, 9);
    expect(p.dailySol).toBeCloseTo(0.006561 / DAYS_PER_YEAR, 9);
  });

  it("keeps the period buckets internally consistent", () => {
    const p = projectEarnings({ solEquivalent: 1, netApyPct: 7 });

    expect(p.weeklySol).toBeCloseTo(p.dailySol * (DAYS_PER_YEAR / WEEKS_PER_YEAR), 9);
    expect(p.monthlySol).toBeCloseTo(p.dailySol * (DAYS_PER_YEAR / MONTHS_PER_YEAR), 6);
    expect(p.yearlySol).toBeCloseTo(p.dailySol * DAYS_PER_YEAR, 9);
  });

  it("projects the position value forward without compounding", () => {
    const p = projectEarnings({ solEquivalent: 0.09, netApyPct: JITO_NET_APY });

    expect(p.valueAfterMonthSol).toBeCloseTo(0.09 + p.monthlySol, 9);
    expect(p.valueAfterYearSol).toBeCloseTo(0.09 + p.yearlySol, 9);
  });

  it("scales linearly with the balance", () => {
    const small = projectEarnings({ solEquivalent: 1, netApyPct: 7 });
    const large = projectEarnings({ solEquivalent: 1_000, netApyPct: 7 });

    expect(large.dailySol).toBeCloseTo(small.dailySol * 1_000, 9);
    expect(large.yearlySol).toBeCloseTo(small.yearlySol * 1_000, 6);
  });

  it("is not eligible without a balance or an APY", () => {
    for (const input of [
      { solEquivalent: 0, netApyPct: 7.29 },
      { solEquivalent: -1, netApyPct: 7.29 },
      { solEquivalent: 0.09, netApyPct: 0 },
      { solEquivalent: 0.09, netApyPct: -3 },
      { solEquivalent: Number.NaN, netApyPct: 7.29 },
      { solEquivalent: 0.09, netApyPct: Number.NaN },
    ]) {
      const p = projectEarnings(input);
      expect(p.eligible).toBe(false);
      expect(p.dailySol).toBe(0);
      expect(p.weeklySol).toBe(0);
      expect(p.monthlySol).toBe(0);
      expect(p.yearlySol).toBe(0);
      expect(p.valueAfterMonthSol).toBe(Number.isFinite(input.solEquivalent) ? Math.max(0, input.solEquivalent) : 0);
    }
  });

  it("converts to USD at the live SOL price", () => {
    const p = projectEarnings({ solEquivalent: 0.09, netApyPct: JITO_NET_APY });
    const usd = earningsUsd(p, 72.17);

    expect(usd).not.toBeNull();
    expect(usd!.yearlyUsd).toBeCloseTo(p.yearlySol * 72.17, 8);
    expect(usd!.monthlyUsd).toBeCloseTo(p.monthlySol * 72.17, 8);
  });

  it("returns no USD view without a usable price", () => {
    const p = projectEarnings({ solEquivalent: 1, netApyPct: 7 });
    expect(earningsUsd(p, null)).toBeNull();
    expect(earningsUsd(p, 0)).toBeNull();
    expect(earningsUsd(p, -5)).toBeNull();
  });

  it("uses the same net APY the recommendation engine shows", () => {
    expect(netApyPctForProvider("jito")).toBeCloseTo(7.29, 2);
    expect(netApyPctForProvider("marinade")).toBeCloseTo(6.98, 2);
    expect(netApyPctForProvider("jito")).toBeGreaterThan(netApyPctForProvider("marinade"));
  });
});
