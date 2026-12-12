/**
 * Monitoring run-cost accounting (pure logic).
 *
 * Phase 2 cost optimizer, v1 = measurement + trend guard. Every monitoring
 * run stamps a `RunCostStats` record onto its source-health entry:
 * wall-clock duration of the fetch+score phase, logical RPC calls issued,
 * StakeWiz payload bytes, and validators analysed. The Owner Daily Brief
 * compares the latest run against the trailing median and warns on a
 * sustained spike — relative trends need no absolute budget guess.
 *
 * Persistence writes are whole-document rewrites; runs stamp the document
 * size measured just before their append (`storeDocBytes`) as the
 * attribution proxy. Recommendation appends are deduped separately
 * (recommendation-service), and last read/write bytes surface in status.
 */

export interface RunCostStats {
  /** Fetch+score wall time in ms (excludes persistence writes). */
  durationMs: number;
  /** Logical Solana RPC calls issued by the live fetch. */
  rpcCalls: number;
  /** StakeWiz JSON payload bytes (0 when enrichment unavailable). */
  enrichmentBytes: number;
  validatorsAnalysed: number;
  /**
   * Intelligence store document bytes measured just before this run's
   * append (proxy for the whole-document rewrite the append triggers).
   * Absent on runs recorded before cost v2.1.
   */
  storeDocBytes?: number;
}

export interface CostTrend {
  latestDurationMs: number;
  /** Median duration of prior runs; null until enough priors exist. */
  medianDurationMs: number | null;
  priorSamples: number;
  /** latest / median; null when median is unavailable or zero. */
  ratio: number | null;
}

/** Prior runs required before a median (and therefore a trend) is trusted. */
export const COST_TREND_MIN_PRIORS = 3;
/** Latest run this many times the trailing median is a cost spike. */
export const COST_SPIKE_RATIO = 2;

export function computeCostTrend(
  samples: ReadonlyArray<{ at: number; durationMs: number }>
): CostTrend | null {
  const valid = samples
    .filter(
      (s) =>
        Number.isFinite(s.at) &&
        Number.isFinite(s.durationMs) &&
        s.durationMs >= 0
    )
    .slice()
    .sort((a, b) => a.at - b.at);
  if (valid.length < 2) return null;

  const latest = valid[valid.length - 1];
  const priors = valid
    .slice(0, -1)
    .map((s) => s.durationMs)
    .sort((a, b) => a - b);
  const priorSamples = priors.length;

  if (priorSamples < COST_TREND_MIN_PRIORS) {
    return {
      latestDurationMs: latest.durationMs,
      medianDurationMs: null,
      priorSamples,
      ratio: null,
    };
  }

  const mid = Math.floor(priors.length / 2);
  const median =
    priors.length % 2 === 1
      ? priors[mid]
      : (priors[mid - 1] + priors[mid]) / 2;

  return {
    latestDurationMs: latest.durationMs,
    medianDurationMs: median,
    priorSamples,
    ratio: median > 0 ? latest.durationMs / median : null,
  };
}
