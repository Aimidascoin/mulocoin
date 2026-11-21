// Truthfulness guard for the public proof page.
//
// A failed RPC read must never be rendered as a verified zero balance or an
// empty deposit history. This helper is intentionally pure so the
// "unavailable, not zero" rule can be unit-tested independently of React.

export interface ProofSnapshotLike {
  marinadeStakedSol: number | null;
  jitoStakedSol: number | null;
  liquidStakedSol: number | null;
}

export interface ProofAvailabilityInput {
  /** The deposit-history endpoint returned a success payload. */
  depositsOk: boolean;
  /** A transport/parse failure invalidated this read round. */
  errorPresent: boolean;
  /** Provider position rows that actually returned data (failed reads absent). */
  positions: ReadonlyArray<{ solEquivalent: number }>;
  /** How many provider reads were attempted. */
  expectedPositions: number;
  /** Wallet snapshot from the separate balances endpoint, or null if it failed. */
  snapshot: ProofSnapshotLike | null;
}

export interface ProofAvailability {
  positionsSol: number;
  positionsComplete: boolean;
  snapshotComplete: boolean;
  /** null means "unknown" — the UI must show Unavailable, never 0. */
  currentSol: number | null;
  liveUnavailable: boolean;
  historyUnavailable: boolean;
}

export function resolveProofAvailability({
  depositsOk,
  errorPresent,
  positions,
  expectedPositions,
  snapshot,
}: ProofAvailabilityInput): ProofAvailability {
  const positionsSol = positions.reduce((sum, p) => sum + p.solEquivalent, 0);
  // A partial position set (one provider timed out) is NOT a complete read.
  const positionsComplete = positions.length === expectedPositions;
  const snapshotComplete =
    snapshot !== null &&
    typeof snapshot.marinadeStakedSol === "number" &&
    typeof snapshot.jitoStakedSol === "number" &&
    typeof snapshot.liquidStakedSol === "number";
  // Prefer the two provider positions, then a complete snapshot. Neither being
  // complete means the live value is unknown — never substitute a zero.
  const currentSol: number | null = positionsComplete
    ? positionsSol
    : snapshotComplete
      ? snapshot.liquidStakedSol
      : null;

  return {
    positionsSol,
    positionsComplete,
    snapshotComplete,
    currentSol,
    liveUnavailable: currentSol === null,
    historyUnavailable: !depositsOk || errorPresent,
  };
}
