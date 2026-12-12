import { describe, expect, it } from "vitest";

import {
  computeSourceDivergence,
  stakewizCommissionToPct,
} from "./divergence";

const rpc = [
  { votePubkey: "A", commission: 5 },
  { votePubkey: "B", commission: 10 },
  { votePubkey: "C", commission: 0 },
  { votePubkey: "D", commission: 7 },
];

describe("stakewizCommissionToPct", () => {
  // Verified against RPC on mainnet: StakeWiz 700 == RPC 7%, 10000 == 100%.
  it("converts basis points to percent", () => {
    expect(stakewizCommissionToPct(0)).toBe(0);
    expect(stakewizCommissionToPct(700)).toBe(7);
    expect(stakewizCommissionToPct(1000)).toBe(10);
    expect(stakewizCommissionToPct(10000)).toBe(100);
    expect(stakewizCommissionToPct(550)).toBe(5.5);
  });
});

describe("computeSourceDivergence", () => {
  it("returns zeros when nothing was compared", () => {
    const stats = computeSourceDivergence({
      rpcValidators: rpc,
      topVotePubkeys: new Set<string>(),
      enrichmentByVote: new Map(),
    });
    expect(stats).toEqual({
      compared: 0,
      divergent: 0,
      rate: 0,
      maxDeltaPct: 0,
      coverage: 0,
      stakewizReturned: 0,
    });
  });

  it("counts agreeing commissions as compared but not divergent", () => {
    const stats = computeSourceDivergence({
      rpcValidators: rpc,
      topVotePubkeys: new Set(["A", "B"]),
      enrichmentByVote: new Map([
        ["A", { commissionPct: 5 }],
        ["B", { commissionPct: 10 }],
      ]),
    });
    expect(stats.compared).toBe(2);
    expect(stats.divergent).toBe(0);
    expect(stats.rate).toBe(0);
    expect(stats.maxDeltaPct).toBe(0);
    expect(stats.coverage).toBe(1);
  });

  it("counts >=1pt mismatches as divergent and tracks the max delta", () => {
    const stats = computeSourceDivergence({
      rpcValidators: rpc,
      topVotePubkeys: new Set(["A", "B", "C"]),
      enrichmentByVote: new Map([
        ["A", { commissionPct: 5 }],
        ["B", { commissionPct: 12 }],
        ["C", { commissionPct: 1 }],
      ]),
    });
    expect(stats.compared).toBe(3);
    expect(stats.divergent).toBe(2);
    expect(stats.rate).toBeCloseTo(2 / 3);
    expect(stats.maxDeltaPct).toBe(2);
  });

  it("ignores sub-point float dust", () => {
    const stats = computeSourceDivergence({
      rpcValidators: rpc,
      topVotePubkeys: new Set(["A"]),
      enrichmentByVote: new Map([["A", { commissionPct: 5.4 }]]),
    });
    expect(stats.compared).toBe(1);
    expect(stats.divergent).toBe(0);
    expect(stats.maxDeltaPct).toBeCloseTo(0.4);
  });

  it("ignores validators outside the enriched top set", () => {
    const stats = computeSourceDivergence({
      rpcValidators: rpc,
      topVotePubkeys: new Set(["A"]),
      enrichmentByVote: new Map([
        ["A", { commissionPct: 5 }],
        ["D", { commissionPct: 99 }],
      ]),
    });
    expect(stats.compared).toBe(1);
    expect(stats.divergent).toBe(0);
    expect(stats.stakewizReturned).toBe(2);
  });

  it("counts coverage from enrichment presence even without a commission", () => {
    const stats = computeSourceDivergence({
      rpcValidators: rpc,
      topVotePubkeys: new Set(["A", "B", "C"]),
      enrichmentByVote: new Map([
        ["A", { commissionPct: 5 }],
        ["B", {}],
      ]),
    });
    expect(stats.compared).toBe(1);
    expect(stats.coverage).toBeCloseTo(2 / 3);
  });
});
