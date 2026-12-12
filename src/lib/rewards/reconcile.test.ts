import { describe, expect, it } from "vitest";

import { reconcileRewards, type RewardsReconciliationInput } from "./reconcile";

const DECIMALS = 6;
const base = (mulo: number) => Math.round(mulo * 10 ** DECIMALS);

function healthy(overrides: Partial<RewardsReconciliationInput> = {}): RewardsReconciliationInput {
  return {
    configured: true,
    issuedTotalPoints: 10_000,
    redeemedTotalBaseUnits: 0,
    paidWindowBaseUnits: 0,
    redeemListComplete: true,
    pendingBaseUnits: 0,
    treasuryMulo: 4_590_000,
    muloPerPoint: 1,
    decimals: DECIMALS,
    ...overrides,
  };
}

describe("reconcileRewards", () => {
  it("reports unavailable when the ledger is not configured", () => {
    const rec = reconcileRewards(healthy({ configured: false }));
    expect(rec.status).toBe("unavailable");
    expect(rec.checks).toEqual({
      paidMatchesCounter: null,
      pendingWithinOutstanding: null,
      treasuryCoversOutstanding: null,
    });
    expect(rec.drift).toEqual([]);
  });

  it("passes all checks on a healthy ledger", () => {
    const rec = reconcileRewards(healthy());
    expect(rec.status).toBe("ok");
    expect(rec.checks).toEqual({
      paidMatchesCounter: true,
      pendingWithinOutstanding: true,
      treasuryCoversOutstanding: true,
    });
  });

  it("flags paid records that disagree with the redeemed counter (complete window)", () => {
    const rec = reconcileRewards(
      healthy({
        redeemedTotalBaseUnits: base(500),
        paidWindowBaseUnits: base(400),
        issuedTotalPoints: 10_000,
      })
    );
    expect(rec.checks.paidMatchesCounter).toBe(false);
    expect(rec.status).toBe("drift");
    expect(rec.drift.join(" ")).toMatch(/counter/);
  });

  it("uses a one-sided window check once the redeem list is truncated", () => {
    // Window sum below the lifetime counter is expected after trimming.
    const behind = reconcileRewards(
      healthy({
        redeemListComplete: false,
        redeemedTotalBaseUnits: base(5_000),
        paidWindowBaseUnits: base(4_000),
        issuedTotalPoints: 20_000,
      })
    );
    expect(behind.checks.paidMatchesCounter).toBe(true);

    // Window sum above the counter can never be explained by trimming.
    const ahead = reconcileRewards(
      healthy({
        redeemListComplete: false,
        redeemedTotalBaseUnits: base(4_000),
        paidWindowBaseUnits: base(5_000),
        issuedTotalPoints: 20_000,
      })
    );
    expect(ahead.checks.paidMatchesCounter).toBe(false);
    expect(ahead.status).toBe("drift");
  });

  it("flags pending liability beyond unclamped outstanding", () => {
    const rec = reconcileRewards(
      healthy({
        issuedTotalPoints: 100,
        pendingBaseUnits: base(150),
      })
    );
    expect(rec.checks.pendingWithinOutstanding).toBe(false);
    expect(rec.status).toBe("drift");
  });

  it("flags redeemed exceeding issued (negative outstanding) as drift", () => {
    const rec = reconcileRewards(
      healthy({
        issuedTotalPoints: 100,
        redeemedTotalBaseUnits: base(150),
        paidWindowBaseUnits: base(150),
        pendingBaseUnits: 0,
      })
    );
    expect(rec.checks.pendingWithinOutstanding).toBe(false);
    expect(rec.status).toBe("drift");
  });

  it("flags treasury shortfall against outstanding", () => {
    const rec = reconcileRewards(
      healthy({
        issuedTotalPoints: 5_000_000,
        treasuryMulo: 4_590_000,
      })
    );
    expect(rec.checks.treasuryCoversOutstanding).toBe(false);
    expect(rec.status).toBe("drift");
  });

  it("tolerates float dust but not real excess", () => {
    const dust = reconcileRewards(
      healthy({
        issuedTotalPoints: 100,
        pendingBaseUnits: base(100) + 500, // 0.0005 MULO over
      })
    );
    expect(dust.checks.pendingWithinOutstanding).toBe(true);

    const real = reconcileRewards(
      healthy({
        issuedTotalPoints: 100,
        pendingBaseUnits: base(100) + 5_000, // 0.005 MULO over
      })
    );
    expect(real.checks.pendingWithinOutstanding).toBe(false);
  });

  it("leaves checks null (not passing) when inputs are unavailable", () => {
    const rec = reconcileRewards(
      healthy({
        treasuryMulo: null,
        pendingBaseUnits: null,
        paidWindowBaseUnits: null,
      })
    );
    expect(rec.checks.treasuryCoversOutstanding).toBeNull();
    expect(rec.checks.pendingWithinOutstanding).toBeNull();
    expect(rec.checks.paidMatchesCounter).toBeNull();
    expect(rec.status).toBe("unavailable");
  });
});
