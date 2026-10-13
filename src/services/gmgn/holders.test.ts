import { describe, expect, it } from "vitest";
import { buildSnapshot } from "@/services/gmgn/holders";
import type { GmgnHolder } from "@/services/gmgn/holders";

function row(overrides: Partial<GmgnHolder>): GmgnHolder {
  return {
    address: "addr",
    addrType: 0,
    name: null,
    twitter: null,
    tags: [],
    topClass: "other",
    balance: 0,
    usdValue: 0,
    supplyPct: 0,
    buyTxCount: 0,
    sellTxCount: 0,
    buyVolumeUsd: 0,
    sellVolumeUsd: 0,
    avgCost: null,
    realizedProfit: null,
    unrealizedProfit: null,
    isOnCurve: false,
    isSuspicious: false,
    startHoldingAt: null,
    lastActive: null,
    fundFrom: null,
    fundFromAddress: null,
    fundAmount: null,
    createdTokenCount: null,
    ...overrides,
  };
}

describe("gmgn holders snapshot", () => {
  it("reports the bonding-curve concentration instead of hollow chips", () => {
    const snapshot = buildSnapshot(
      [
        row({ address: "pool", addrType: 2, balance: 994_573_161, supplyPct: 0.99457316 }),
        row({ address: "creator", tags: ["creator"], topClass: "creator", balance: 4_587_720, supplyPct: 0.00458772 }),
        row({ address: "other", balance: 839_117, supplyPct: 0.00083911 }),
      ],
      "chain"
    );
    expect(snapshot.source).toBe("chain");
    expect(snapshot.summary.available).toBe(true);
    expect(snapshot.summary.holderCount).toBe(3);
    expect(snapshot.summary.poolShare).toBeCloseTo(0.99457316, 6);
    expect(snapshot.summary.devShare).toBeCloseTo(0.00458772, 6);
    expect(snapshot.summary.top10).toBeCloseTo(0.99457316 + 0.00458772 + 0.00083911, 6);
    // Almost everything sits in the pool: degenerate float triggers the
    // absolute-balance display mode instead of misleading share chips.
    expect(snapshot.summary.degenerateFloat).toBe(true);
  });

  it("handles an empty list without NaN", () => {
    const snapshot = buildSnapshot([], "gmgn");
    expect(snapshot.summary.holderCount).toBe(0);
    expect(snapshot.summary.poolShare).toBeNull();
    expect(snapshot.summary.top10).toBe(0);
    expect(Number.isFinite(snapshot.summary.floatPct ?? NaN)).toBe(true);
  });
});
