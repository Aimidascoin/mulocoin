/**
 * Rewards ledger reconciler (pure logic, read-only).
 *
 * The brief's liability guard estimates exposure (outstanding vs treasury).
 * This reconciler goes further: it re-checks the ledger's own invariants in
 * integer base units and names any that fail, so counter/record drift is
 * caught before it becomes wrong payouts:
 *
 * 1. Paid redemption records must sum to the `redeemed-total` counter.
 *    The redeem list is trimmed to the newest 100 ids (`REDEEM_KEEP`), so
 *    equality is only asserted while that window is complete; after that
 *    the check becomes one-sided (window sum must not exceed the counter).
 * 2. Pending liability must fit inside unclamped outstanding
 *    (issued x rate - redeemed). Unclamped matters: a negative outstanding
 *    (redeemed more than issued) is itself drift, and callers that clamp
 *    at zero would hide it.
 * 3. Treasury balance must cover outstanding liability.
 *
 * A check whose inputs are unavailable reports `null` (unknown), never a
 * fabricated pass. Comparisons tolerate 0.001 MULO of float dust from
 * rate conversion; ledger counters themselves are exact integers.
 */

export interface RewardsReconciliationInput {
  configured: boolean;
  /** Lifetime points issued (ledger counter). */
  issuedTotalPoints: number | null;
  /** Lifetime Mulo base units paid out (ledger counter). */
  redeemedTotalBaseUnits: number | null;
  /** Sum of base units over `paid` records in the visible redeem window. */
  paidWindowBaseUnits: number | null;
  /** True when the redeem window contains every redemption ever made. */
  redeemListComplete: boolean;
  /** Sum of base units over currently pending redemption records. */
  pendingBaseUnits: number | null;
  /** Treasury MULO balance in UI units; null when the chain read failed. */
  treasuryMulo: number | null;
  muloPerPoint: number;
  decimals: number;
}

export interface RewardsReconciliation {
  status: "ok" | "drift" | "unavailable";
  checks: {
    paidMatchesCounter: boolean | null;
    pendingWithinOutstanding: boolean | null;
    treasuryCoversOutstanding: boolean | null;
  };
  /** Human-readable failed invariants (empty unless status is "drift"). */
  drift: string[];
}

function fmtMulo(baseUnits: number, scale: number): string {
  return Math.round(baseUnits / scale).toLocaleString("en-US");
}

export function reconcileRewards(
  input: RewardsReconciliationInput
): RewardsReconciliation {
  const checks: RewardsReconciliation["checks"] = {
    paidMatchesCounter: null,
    pendingWithinOutstanding: null,
    treasuryCoversOutstanding: null,
  };
  if (!input.configured) {
    return { status: "unavailable", checks, drift: [] };
  }

  const scale = 10 ** input.decimals;
  const epsBase = Math.max(1, Math.round(scale * 0.001));
  const drift: string[] = [];

  const finite = (v: number | null): v is number =>
    v !== null && Number.isFinite(v);

  // 1. Paid records vs redeemed-total counter.
  if (finite(input.redeemedTotalBaseUnits) && finite(input.paidWindowBaseUnits)) {
    const diff = input.paidWindowBaseUnits - input.redeemedTotalBaseUnits;
    const pass = input.redeemListComplete
      ? Math.abs(diff) <= epsBase
      : diff <= epsBase;
    checks.paidMatchesCounter = pass;
    if (!pass) {
      drift.push(
        input.redeemListComplete
          ? `Paid redemption records sum to ${fmtMulo(input.paidWindowBaseUnits, scale)} MULO but the redeemed-total counter reads ${fmtMulo(input.redeemedTotalBaseUnits, scale)} MULO.`
          : `Paid records in the visible redeem window (${fmtMulo(input.paidWindowBaseUnits, scale)} MULO) exceed the redeemed-total counter (${fmtMulo(input.redeemedTotalBaseUnits, scale)} MULO).`
      );
    }
  }

  // Unclamped outstanding liability in base units (negative is drift).
  const outstandingBase =
    finite(input.issuedTotalPoints) && finite(input.redeemedTotalBaseUnits)
      ? Math.round(input.issuedTotalPoints * input.muloPerPoint * scale) -
        input.redeemedTotalBaseUnits
      : null;

  // 2. Pending liability must fit inside outstanding.
  if (finite(input.pendingBaseUnits) && outstandingBase !== null) {
    const pass = input.pendingBaseUnits <= outstandingBase + epsBase;
    checks.pendingWithinOutstanding = pass;
    if (!pass) {
      drift.push(
        `Pending redemptions (${fmtMulo(input.pendingBaseUnits, scale)} MULO) exceed outstanding liability (${fmtMulo(outstandingBase, scale)} MULO).`
      );
    }
  }

  // 3. Treasury must cover outstanding.
  if (outstandingBase !== null && finite(input.treasuryMulo)) {
    const pass = outstandingBase <= input.treasuryMulo * scale + epsBase;
    checks.treasuryCoversOutstanding = pass;
    if (!pass) {
      drift.push(
        `Outstanding liability (${fmtMulo(outstandingBase, scale)} MULO) exceeds the treasury balance (${fmtMulo(input.treasuryMulo * scale, scale)} MULO).`
      );
    }
  }

  const evaluated = Object.values(checks).filter((v) => v !== null).length;
  return {
    status: drift.length > 0 ? "drift" : evaluated > 0 ? "ok" : "unavailable",
    checks,
    drift,
  };
}
