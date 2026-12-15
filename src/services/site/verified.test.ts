import { describe, expect, it } from "vitest";
import {
  initialSupplyFromSnapshot,
  type VerifiedSnapshot,
} from "./verified";

function snap(patch: Partial<VerifiedSnapshot>): VerifiedSnapshot {
  return {
    at: 1,
    priceUsd: null,
    priceSol: null,
    curveSol: null,
    curveTarget: 85,
    curvePct: null,
    mintAuthorityRenounced: null,
    freezeAuthorityNone: null,
    rugcheckScore: null,
    rugcheckRisks: null,
    concentrationPct: null,
    creatorPct: null,
    holderCount: null,
    confirmedTrades: null,
    tradingEnabled: null,
    supplyCirculating: null,
    supplyLocked: null,
    supplySymbol: null,
    ...patch,
  };
}

describe("initialSupplyFromSnapshot", () => {
  it("maps snapshot supply facts with derived burned", () => {
    const seed = initialSupplyFromSnapshot(
      snap({ supplyCirculating: 7_869_047, supplyLocked: 992_130_953, supplySymbol: "MULO" })
    );
    expect(seed).toEqual({
      totalSupply: 1_000_000_000,
      circulatingSupply: 7_869_047,
      lockedInCurve: 992_130_953,
      burned: 0,
      symbol: "MULO",
      mint: "CrW8SUAiL7hvCTkKL4esWyTE5XiqANZZo5sW3GXQpump",
    });
  });

  it("returns null without complete supply facts", () => {
    expect(initialSupplyFromSnapshot(null)).toBeNull();
    expect(initialSupplyFromSnapshot(snap({}))).toBeNull();
    expect(
      initialSupplyFromSnapshot(snap({ supplyCirculating: 100 }))
    ).toBeNull();
    expect(
      initialSupplyFromSnapshot(snap({ supplyLocked: 100 }))
    ).toBeNull();
  });

  it("defaults the symbol when the snapshot omits it", () => {
    const seed = initialSupplyFromSnapshot(
      snap({ supplyCirculating: 100, supplyLocked: 200 })
    );
    expect(seed?.symbol).toBe("MULO");
    expect(seed?.burned).toBe(1_000_000_000 - 300);
  });
});
