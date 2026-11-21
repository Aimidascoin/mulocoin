import { describe, expect, it } from "vitest";
import { resolveProofAvailability } from "./proof-availability";

const snapshot = (marinade: number | null, jito: number | null, total: number | null) => ({
  marinadeStakedSol: marinade,
  jitoStakedSol: jito,
  liquidStakedSol: total,
});

describe("resolveProofAvailability", () => {
  it("uses both provider positions when all reads succeeded", () => {
    const r = resolveProofAvailability({
      depositsOk: true,
      errorPresent: false,
      positions: [{ solEquivalent: 0.09 }, { solEquivalent: 0.09004 }],
      expectedPositions: 2,
      snapshot: snapshot(0.09, 0.09004, 0.18004),
    });
    expect(r.positionsComplete).toBe(true);
    expect(r.currentSol).toBeCloseTo(0.18004, 6);
    expect(r.liveUnavailable).toBe(false);
    expect(r.historyUnavailable).toBe(false);
  });

  it("falls back to a COMPLETE snapshot when a position read failed", () => {
    const r = resolveProofAvailability({
      depositsOk: true,
      errorPresent: false,
      positions: [{ solEquivalent: 0.09 }],
      expectedPositions: 2,
      snapshot: snapshot(0.09, 0.09004, 0.18004),
    });
    expect(r.positionsComplete).toBe(false);
    expect(r.snapshotComplete).toBe(true);
    expect(r.currentSol).toBe(0.18004);
    expect(r.liveUnavailable).toBe(false);
  });

  it("reports unavailable — never zero — when no live read is complete", () => {
    const r = resolveProofAvailability({
      depositsOk: true,
      errorPresent: false,
      positions: [],
      expectedPositions: 2,
      // Partial snapshot: one provider timed out.
      snapshot: snapshot(0.09, null, 0.09),
    });
    expect(r.currentSol).toBeNull();
    expect(r.liveUnavailable).toBe(true);
  });

  it("reports unavailable when nothing could be read at all", () => {
    const r = resolveProofAvailability({
      depositsOk: false,
      errorPresent: true,
      positions: [],
      expectedPositions: 2,
      snapshot: null,
    });
    expect(r.currentSol).toBeNull();
    expect(r.liveUnavailable).toBe(true);
    expect(r.historyUnavailable).toBe(true);
  });

  it("treats a failed deposit read as an unavailable history", () => {
    const r = resolveProofAvailability({
      depositsOk: false,
      errorPresent: false,
      positions: [{ solEquivalent: 0.09 }, { solEquivalent: 0.09004 }],
      expectedPositions: 2,
      snapshot: null,
    });
    expect(r.historyUnavailable).toBe(true);
    // Live value is still truthful even though history failed.
    expect(r.liveUnavailable).toBe(false);
  });

  it("keeps a verified zero from a complete snapshot as zero", () => {
    const r = resolveProofAvailability({
      depositsOk: true,
      errorPresent: false,
      positions: [],
      expectedPositions: 2,
      snapshot: snapshot(0, 0, 0),
    });
    expect(r.currentSol).toBe(0);
    expect(r.liveUnavailable).toBe(false);
  });
});
