import { describe, it, expect } from "vitest";
import {
  parseBondingCurveData,
  slippageToPercent,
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