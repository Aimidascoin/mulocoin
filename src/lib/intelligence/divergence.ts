/**
 * Data-quality guard: RPC-vs-StakeWiz commission divergence (pure logic).
 *
 * RPC is authoritative for scoring. StakeWiz only enriches (uptime / skip /
 * APY), but it also reports each validator's commission — when the two
 * sources disagree on many top validators, the enrichment feed is stale or
 * miskeyed and its other signals deserve lower confidence. This module only
 * measures disagreement; it never overrides RPC values.
 *
 * A validator counts as divergent when commissions differ by at least one
 * full percentage point (both sources report integer percents; sub-point
 * float dust is ignored).
 */

export interface SourceDivergenceStats {
  /** Top validators compared (both sources reported a commission). */
  compared: number;
  /** Compared validators whose commissions differ by >= 1 point. */
  divergent: number;
  /** divergent / compared (0 when compared is 0). */
  rate: number;
  /** Largest absolute commission delta seen, in percentage points. */
  maxDeltaPct: number;
  /** Share of the enriched top set found in the enrichment payload (0..1). */
  coverage: number;
  /** Validators returned by the enrichment source. */
  stakewizReturned: number;
}

/**
 * StakeWiz reports `commission` in basis points (verified against RPC
 * 2026-12-12: SW 700 == RPC 7%, SW 10000 == RPC 100%). Convert at ingestion
 * so every comparison below is percent-vs-percent.
 */
export function stakewizCommissionToPct(bps: number): number {
  return bps / 100;
}

/**
 * A percent-vs-percent commission delta cannot exceed 100 points. A larger
 * recorded delta means the measurement itself was unit-corrupted (e.g. a
 * pre-fix run that compared raw bps), so the brief ignores it as unmeasured
 * instead of alarming on impossible evidence.
 */
export const MAX_PLAUSIBLE_DELTA_PCT = 100;

/** Below this many compared validators the rate is noise, not signal. */
export const DIVERGENCE_MIN_COMPARED = 50;
/** Divergence rate above which the brief warns. */
export const DIVERGENCE_WARNING_RATE = 0.05;
/** Divergence rate above which the brief escalates to critical. */
export const DIVERGENCE_CRITICAL_RATE = 0.2;

export interface DivergenceInputs {
  /** RPC validators (authoritative commission per vote account). */
  rpcValidators: ReadonlyArray<{ votePubkey: string; commission: number }>;
  /** Validators the enrichment was attempted for (top-N by stake). */
  topVotePubkeys: ReadonlySet<string>;
  /** Enrichment payload keyed by vote pubkey. */
  enrichmentByVote: ReadonlyMap<string, { commissionPct?: number }>;
}

export function computeSourceDivergence(
  inputs: DivergenceInputs
): SourceDivergenceStats {
  const { rpcValidators, topVotePubkeys, enrichmentByVote } = inputs;
  const rpcByVote = new Map<string, number>();
  for (const v of rpcValidators) {
    if (Number.isFinite(v.commission)) rpcByVote.set(v.votePubkey, v.commission);
  }

  let compared = 0;
  let divergent = 0;
  let maxDeltaPct = 0;
  let enrichedTop = 0;

  for (const vote of topVotePubkeys) {
    const extra = enrichmentByVote.get(vote);
    if (!extra) continue;
    enrichedTop += 1;
    const stakewizCommission = extra.commissionPct;
    if (
      typeof stakewizCommission !== "number" ||
      !Number.isFinite(stakewizCommission)
    ) {
      continue;
    }
    const rpcCommission = rpcByVote.get(vote);
    if (rpcCommission === undefined) continue;
    compared += 1;
    const delta = Math.abs(rpcCommission - stakewizCommission);
    if (delta > maxDeltaPct) maxDeltaPct = delta;
    if (delta >= 1) divergent += 1;
  }

  return {
    compared,
    divergent,
    rate: compared > 0 ? divergent / compared : 0,
    maxDeltaPct,
    coverage: topVotePubkeys.size > 0 ? enrichedTop / topVotePubkeys.size : 0,
    stakewizReturned: enrichmentByVote.size,
  };
}
