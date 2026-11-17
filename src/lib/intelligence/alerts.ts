/**
 * Alert derivation for validator monitoring.
 *
 * Alerts describe **changes since the previous stored snapshot**, not the
 * absolute state of the network. A first observation records a snapshot but
 * raises no alert: otherwise every run against a fresh store would emit one
 * CRITICAL alert per delinquent validator and drown the real events.
 */

import { isEligibleForRecommendation } from "./ranking";
import { STALE_DATA_MS } from "./scoring";
import type {
  ValidatorAlert,
  ValidatorRawData,
  ValidatorScore,
  ValidatorSnapshot,
} from "./types";

export const MIN_SCORE_DROP = 5;
export const MIN_SKIP_INCREASE_PCT = 5;
export const MIN_COMMISSION_CHANGE_PCT = 0.5;
export const MIN_STAKE_CHANGE_RATIO = 0.1;

export interface AlertInput {
  validator: ValidatorRawData;
  score: ValidatorScore;
  previous: ValidatorSnapshot | null;
  /** Human label used in messages (validator name or shortened key). */
  label: string;
  /** Reference timestamp for alert records. Defaults to `Date.now()`. */
  now?: number;
}

function makeAlert(
  type: ValidatorAlert["type"],
  level: ValidatorAlert["level"],
  votePubkey: string,
  message: string,
  evidence: Record<string, unknown>,
  now: number
): ValidatorAlert {
  return {
    id: `${type}-${votePubkey}-${now}-${Math.random().toString(36).slice(2, 8)}`,
    level,
    votePubkey,
    type,
    message,
    evidence,
    timestamp: now,
  };
}

/**
 * Whether a stored snapshot satisfied the recommendation policy. Used to
 * distinguish "newly ineligible" from "still ineligible" without re-scoring
 * historical evidence.
 */
export function snapshotWasEligible(snapshot: ValidatorSnapshot): boolean {
  return (
    !snapshot.delinquent &&
    snapshot.epochVoteAccount &&
    snapshot.activatedStakeLamports > 0 &&
    snapshot.commission >= 0 &&
    snapshot.commission <= 100
  );
}

export function deriveValidatorAlerts(input: AlertInput): ValidatorAlert[] {
  const { validator, score, previous, label } = input;
  const now = input.now ?? Date.now();

  // No previous snapshot ⇒ nothing to compare against, so no change alert.
  if (!previous) return [];

  const alerts: ValidatorAlert[] = [];
  const push = (
    type: ValidatorAlert["type"],
    level: ValidatorAlert["level"],
    message: string,
    evidence: Record<string, unknown>
  ) =>
    alerts.push(
      makeAlert(type, level, validator.votePubkey, message, evidence, now)
    );

  if (validator.delinquent) {
    if (!previous.delinquent) {
      push("DELINQUENT", "CRITICAL", `${label} is delinquent.`, {
        previous: false,
        current: true,
      });
    }
    return alerts;
  }

  if (previous.delinquent) {
    push("RECOVERED", "INFORMATION", `${label} is no longer delinquent.`, {
      previousDelinquent: true,
    });
  }

  if (!isEligibleForRecommendation(validator) && snapshotWasEligible(previous)) {
    push(
      "ELIGIBILITY_FAILED",
      "CRITICAL",
      `${label} no longer satisfies the delegation eligibility policy.`,
      {
        commission: validator.commission,
        epochVoteAccount: validator.epochVoteAccount,
        activatedStakeLamports: validator.activatedStakeLamports,
      }
    );
  }

  if (
    score.inputs.dataFreshnessMs !== null &&
    score.inputs.dataFreshnessMs > STALE_DATA_MS
  ) {
    push("DATA_STALE", "WARNING", `${label} evidence is stale.`, {
      dataFreshnessMs: score.inputs.dataFreshnessMs,
    });
  }

  if (validator.commission - previous.commission >= MIN_COMMISSION_CHANGE_PCT) {
    push(
      "COMMISSION_INCREASE",
      "WARNING",
      `${label} commission increased from ${previous.commission}% to ${validator.commission}%.`,
      { previous: previous.commission, current: validator.commission }
    );
  } else if (
    previous.commission - validator.commission >=
    MIN_COMMISSION_CHANGE_PCT
  ) {
    push(
      "COMMISSION_IMPROVEMENT",
      "INFORMATION",
      `${label} commission decreased from ${previous.commission}% to ${validator.commission}%.`,
      { previous: previous.commission, current: validator.commission }
    );
  }

  if (
    score.inputs.skipRatePct !== null &&
    previous.skipRatePct !== null &&
    score.inputs.skipRatePct - previous.skipRatePct >= MIN_SKIP_INCREASE_PCT
  ) {
    push(
      "SKIP_RATE_INCREASE",
      "WARNING",
      `${label} skip rate rose from ${previous.skipRatePct.toFixed(2)}% to ${score.inputs.skipRatePct.toFixed(2)}%.`,
      { previous: previous.skipRatePct, current: score.inputs.skipRatePct }
    );
  }

  if (previous.score - score.total >= MIN_SCORE_DROP) {
    push(
      "SCORE_DROP",
      "WARNING",
      `${label} intelligence score dropped from ${previous.score.toFixed(1)} to ${score.total.toFixed(1)}.`,
      { previous: previous.score, current: score.total }
    );
  } else if (score.total - previous.score >= MIN_SCORE_DROP) {
    push(
      "SCORE_IMPROVEMENT",
      "INFORMATION",
      `${label} intelligence score improved from ${previous.score.toFixed(1)} to ${score.total.toFixed(1)}.`,
      { previous: previous.score, current: score.total }
    );
  }

  if (previous.activatedStakeLamports > 0) {
    const ratio =
      (validator.activatedStakeLamports - previous.activatedStakeLamports) /
      previous.activatedStakeLamports;
    if (Math.abs(ratio) >= MIN_STAKE_CHANGE_RATIO) {
      push(
        "STAKE_CHANGE",
        "INFORMATION",
        `${label} delegated stake changed by ${(ratio * 100).toFixed(1)}%.`,
        {
          previous: previous.activatedStakeLamports,
          current: validator.activatedStakeLamports,
        }
      );
    }
  }

  return alerts;
}
