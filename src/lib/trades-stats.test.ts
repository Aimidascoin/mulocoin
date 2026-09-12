import { describe, expect, it } from "vitest";
import { computeTradeStats, type TradeRow } from "./trades-stats";

function row(partial: Partial<TradeRow> & { side: "buy" | "sell" }): TradeRow {
  return {
    amountSol: 0.01,
    amountMulo: 100_000,
    time: 1_000_000,
    wallet: "w1",
    ...partial,
  };
}

describe("computeTradeStats", () => {
  it("aggregates buy/sell counts, unique wallets and volumes", () => {
    const trades = [
      row({ side: "buy", wallet: "a", amountSol: 0.02 }),
      row({ side: "buy", wallet: "b", amountSol: 0.01 }),
      row({ side: "buy", wallet: "c", amountSol: 0.005 }),
      row({ side: "sell", wallet: "a", amountSol: 0.007 }),
    ];
    const s = computeTradeStats(trades, 2_000_000);
    expect(s.buys).toBe(3);
    expect(s.sells).toBe(1);
    expect(s.buyers).toBe(3);
    expect(s.sellers).toBe(1);
    expect(s.buyVolumeSol).toBeCloseTo(0.035);
    expect(s.sellVolumeSol).toBeCloseTo(0.007);
    expect(s.volumeSol).toBeCloseTo(0.042);
  });

  it("counts a wallet once per side even with repeated trades", () => {
    const trades = [
      row({ side: "buy", wallet: "a" }),
      row({ side: "buy", wallet: "a" }),
      row({ side: "sell", wallet: "b", amountSol: 0.001 }),
      row({ side: "sell", wallet: "b", amountSol: 0.001 }),
    ];
    const s = computeTradeStats(trades, 2_000_000);
    expect(s.buyers).toBe(1);
    expect(s.sellers).toBe(1);
  });

  it("uses the closest trade at/before a window start as the change base", () => {
    const trades = [
      row({ side: "buy", time: 0, amountSol: 0.04, amountMulo: 1_000_000 }),
      row({ side: "buy", time: 400_000, amountSol: 0.05, amountMulo: 1_000_000 }),
    ];
    const now = 600_000; // 5m window starts at 300_000 -> base = first trade
    const s = computeTradeStats(trades, now);
    // last price 0.05/1e6, base 0.04/1e6 => +25%
    expect(s.priceChangePct.m5).toBeCloseTo(25);
  });

  it("anchors change to launch price when the whole history is inside the window", () => {
    const trades = [
      row({ side: "buy", time: 0, amountSol: 0.1, amountMulo: 1_000_000 }),
      row({ side: "buy", time: 60_000, amountSol: 0.2, amountMulo: 1_000_000 }),
    ];
    const s = computeTradeStats(trades, 120_000);
    // all trades after start(=0): base = earliest trade => +100%
    expect(s.priceChangePct.h1).toBeCloseTo(100);
  });

  it("uses the newest trade before the window start as a flat base when no trades fall inside", () => {
    const trades = [
      row({ side: "buy", time: 40_000_000.003 }),
      row({ side: "sell", time: 40_000_100.003, amountSol: 0.003 }),
    ];
    const now = 50_050_000.004; // 5m window start = now-300s, no trades inside
    const s = computeTradeStats(trades, now);
    // last price == base (both the 0.003 SOL / 100k MULO sell) => 0%
    expect(s.priceChangePct.m5).toBeCloseTo(0);
  });

  it("returns empty aggregates for no trades", () => {
    const s = computeTradeStats([]);
    expect(s.buys).toBe(0);
    expect(s.sells).toBe(0);
    expect(s.buyers).toBe(0);
    expect(s.sellers).toBe(0);
    expect(s.volumeSol).toBe(0);
    expect(s.priceChangePct.h24).toBeNull();
  });
});