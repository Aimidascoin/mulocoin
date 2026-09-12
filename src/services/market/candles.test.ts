import { describe, it, expect } from "vitest";
import {
  buildCandlesFromSwaps,
  candleIntervalSeconds,
} from "@/services/market/candles";

type SwapInput = {
  time: number;
  side: "buy" | "sell";
  amountSol: number;
  amountMulo: number;
};

describe("candleIntervalSeconds", () => {
  it("maps every supported interval", () => {
    expect(candleIntervalSeconds("1m")).toBe(60);
    expect(candleIntervalSeconds("5m")).toBe(300);
    expect(candleIntervalSeconds("15m")).toBe(900);
    expect(candleIntervalSeconds("1H")).toBe(3600);
    expect(candleIntervalSeconds("4H")).toBe(14400);
    expect(candleIntervalSeconds("1D")).toBe(86400);
    expect(candleIntervalSeconds("1W")).toBe(604800);
  });

  it("falls back to 60s for unknown intervals", () => {
    expect(candleIntervalSeconds("banana")).toBe(60);
  });
});

describe("buildCandlesFromSwaps", () => {
  it("returns empty for no swaps", () => {
    expect(buildCandlesFromSwaps([], 60)).toEqual([]);
  });

  it("buckets swaps into correct candles by interval", () => {
    const base = 1_700_000_000_000;
    const swaps: SwapInput[] = [
      { time: base, side: "buy", amountSol: 0.02, amountMulo: 1_000_000 },
      { time: base + 30_000, side: "sell", amountSol: 0.03, amountMulo: 2_000_000 },
      { time: base + 90_000, side: "buy", amountSol: 0.05, amountMulo: 1_500_000 },
    ];
    const candles = buildCandlesFromSwaps(swaps, 60);

    expect(candles).toHaveLength(2);

    const first = candles[0];
    const second = candles[1];

    expect(first.buys).toBe(1);
    expect(first.sells).toBe(1);
    expect(first.open).toBeCloseTo(0.02 / 1_000_000, 14);
    expect(first.close).toBeCloseTo(0.03 / 2_000_000, 14);
    expect(first.high).toBeCloseTo(0.02 / 1_000_000, 14);
    expect(first.low).toBeCloseTo(0.03 / 2_000_000, 14);
    expect(first.volume).toBeCloseTo(0.05, 10);

    expect(second.buys).toBe(1);
    expect(second.sells).toBe(0);
    expect(second.time - first.time).toBe(60_000);
  });
});