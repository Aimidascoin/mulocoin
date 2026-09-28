import { describe, it, expect } from "vitest";
import {
  buildPumpFunMarket,
  parseBondingCurveData,
  slippageToPercent,
  type BondingCurveState,
} from "@/lib/trading/pumpfun/curve";

function big(value: string): bigint {
  return BigInt(value);
}

function buildCurveBytes(opts: {
  virtualTokenReserves: bigint;
  virtualSolReserves: bigint;
  realTokenReserves: bigint;
  realSolReserves: bigint;
  totalSupply: bigint;
  complete: boolean;
  creator: Uint8Array;
}): Buffer {
  const buf = Buffer.alloc(124);
  buf.writeBigUInt64LE(big("22"), 0);
  buf.writeBigUInt64LE(opts.virtualTokenReserves, 8);
  buf.writeBigUInt64LE(opts.virtualSolReserves, 16);
  buf.writeBigUInt64LE(opts.realTokenReserves, 24);
  buf.writeBigUInt64LE(opts.realSolReserves, 32);
  buf.writeBigUInt64LE(opts.totalSupply, 40);
  buf.writeUInt8(Number(opts.complete), 48);
  Buffer.from(opts.creator).copy(buf, 49);
  return buf;
}

describe("parseBondingCurveData", () => {
  it("parses live mainnet curve values", () => {
    const data = parseBondingCurveData(
      buildCurveBytes({
        virtualTokenReserves: big("1072646865272799"),
        virtualSolReserves: big("30009876542"),
        realTokenReserves: big("792746865272799"),
        realSolReserves: big("9876542"),
        totalSupply: big("1000000000000000"),
        complete: false,
        creator: new Uint8Array(32).fill(9),
      })
    );

    expect(data.virtualTokenReserves).toBe(big("1072646865272799"));
    expect(data.virtualSolReserves).toBe(big("30009876542"));
    expect(data.realTokenReserves).toBe(big("792746865272799"));
    expect(data.realSolReserves).toBe(big("9876542"));
    expect(data.tokenTotalSupply).toBe(big("1000000000000000"));
    expect(data.complete).toBe(false);
    expect(data.creator.length).toBeGreaterThan(0);
  });

  it("rejects buffers that are too short", () => {
    expect(() => parseBondingCurveData(Buffer.alloc(80))).toThrow();
  });

  it("marks graduated markets complete", () => {
    const data = parseBondingCurveData(
      buildCurveBytes({
        virtualTokenReserves: big("1"),
        virtualSolReserves: big("1"),
        realTokenReserves: big("1"),
        realSolReserves: big("1"),
        totalSupply: big("1"),
        complete: true,
        creator: new Uint8Array(32),
      })
    );
    expect(data.complete).toBe(true);
  });
});

describe("slippageToPercent", () => {
  it("converts decimal slippage to percent for the gateway", () => {
    expect(slippageToPercent(0.005)).toBe(0.5);
    expect(slippageToPercent(0.2)).toBe(20);
    expect(slippageToPercent(0.5)).toBe(50);
  });
});

function curveState(opts: {
  virtualSol: string;
  virtualToken: string;
  realSol: string;
  realToken: string;
  complete?: boolean;
}): BondingCurveState {
  return parseBondingCurveData(
    buildCurveBytes({
      virtualTokenReserves: big(opts.virtualToken),
      virtualSolReserves: big(opts.virtualSol),
      realTokenReserves: big(opts.realToken),
      realSolReserves: big(opts.realSol),
      totalSupply: big("1000000000000000"),
      complete: opts.complete ?? false,
      creator: new Uint8Array(32),
    })
  );
}

describe("buildPumpFunMarket progress", () => {
  it("bases graduation progress on real SOL raised, in lamports", () => {
    const market = buildPumpFunMarket(
      curveState({
        virtualSol: "30000000000",
        virtualToken: "1072646865272799",
        realSol: "100000000",
        realToken: "792746865272799",
      }),
      "mint",
      "curve"
    );
    expect(market.virtualSolReserves).toBeCloseTo(30, 6);
    expect(market.realSolReserves).toBeCloseTo(0.1, 6);
    expect(market.progress).toBeCloseTo((0.1 / 85) * 100, 6);
  });

  it("raises progress as real SOL grows toward the 85 SOL target", () => {
    const early = buildPumpFunMarket(
      curveState({
        virtualSol: "30000000000",
        virtualToken: "1072646865272799",
        realSol: "2500000000",
        realToken: "792746865272799",
      }),
      "mint",
      "curve"
    );
    const late = buildPumpFunMarket(
      curveState({
        virtualSol: "1200000000000",
        virtualToken: "1072646865272799",
        realSol: "50000000000",
        realToken: "792746865272799",
      }),
      "mint",
      "curve"
    );
    expect(early.progress).toBeCloseTo((2.5 / 85) * 100, 6);
    expect(late.progress).toBeCloseTo((50 / 85) * 100, 6);
    expect(late.progress).toBeGreaterThan(early.progress);
  });

  it("caps at 100% once real SOL reaches the target", () => {
    const reached = buildPumpFunMarket(
      curveState({
        virtualSol: "30000000000",
        virtualToken: "1072646865272799",
        realSol: "850000000000",
        realToken: "792746865272799",
      }),
      "mint",
      "curve"
    );
    const over = buildPumpFunMarket(
      curveState({
        virtualSol: "30000000000",
        virtualToken: "1072646865272799",
        realSol: "1200000000000",
        realToken: "792746865272799",
      }),
      "mint",
      "curve"
    );
    expect(reached.progress).toBe(100);
    expect(over.progress).toBe(100);
  });

  it("reports zero progress for an untouched curve", () => {
    const market = buildPumpFunMarket(
      curveState({
        virtualSol: "30000000000",
        virtualToken: "1072646865272799",
        realSol: "0",
        realToken: "792746865272799",
      }),
      "mint",
      "curve"
    );
    expect(market.progress).toBe(0);
  });
});