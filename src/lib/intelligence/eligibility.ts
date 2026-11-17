/**
 * SOLMINER Validator Eligibility — deterministic policy check.
 *
 * The AI recommendation is never proof of eligibility. Before a staking
 * transaction is prepared the server must supply fresh, independently read
 * mainnet evidence to this function. If any required fact is missing the
 * result is `verified: false` and the staking flow must stop.
 */

import type { EligibilityResult } from "./types";

export const VOTE_PROGRAM_ID = "Vote111111111111111111111111111111111111111";
export const MAINNET_CLUSTER = "mainnet-beta";
export const MAX_ELIGIBILITY_AGE_MS = 5 * 60 * 1000;

export interface EligibilityEvidence {
  votePubkey: string;
  /** The cluster the RPC actually reported. */
  cluster: string | null;
  voteAccountExists: boolean;
  ownerProgramId: string | null;
  nodePubkey: string | null;
  epochVoteAccount: boolean;
  delinquent: boolean;
  commission: number | null;
  /** What the user/recommendation asked to delegate to. */
  expectedVotePubkey: string | null;
  dataFetchedAt: number;
  now?: number;
  maxAgeMs?: number;
}

function isValidPubkey(value: string): boolean {
  return /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(value);
}

export function assessEligibility(
  evidence: EligibilityEvidence
): EligibilityResult {
  const now = evidence.now ?? Date.now();
  const maxAge = evidence.maxAgeMs ?? MAX_ELIGIBILITY_AGE_MS;
  const base = {
    network: "solana-mainnet" as const,
    votePubkey: evidence.votePubkey,
    verification_timestamp: new Date(now).toISOString(),
  };

  const fail = (reason: string, identity: string | null = evidence.nodePubkey): EligibilityResult => ({
    ...base,
    verified: false,
    validator_identity: identity,
    eligible_for_delegation: false,
    commission: evidence.commission,
    delinquent: evidence.delinquent,
    reason,
  });

  if (!isValidPubkey(evidence.votePubkey)) {
    return fail("Vote account public key is not a valid Solana address.");
  }
  if (evidence.expectedVotePubkey && evidence.expectedVotePubkey !== evidence.votePubkey) {
    return fail("The verified vote account does not match the selected validator.");
  }
  if (evidence.cluster !== MAINNET_CLUSTER) {
    return fail(
      `RPC cluster is ${evidence.cluster ?? "unknown"}, expected ${MAINNET_CLUSTER}.`
    );
  }
  if (!evidence.voteAccountExists) {
    return fail("Vote account does not exist on mainnet.");
  }
  if (evidence.ownerProgramId !== VOTE_PROGRAM_ID) {
    return fail("Account is not owned by the Solana Vote program.");
  }
  if (!evidence.nodePubkey || !isValidPubkey(evidence.nodePubkey)) {
    return fail("Validator identity public key is missing or invalid.");
  }
  if (!evidence.epochVoteAccount) {
    return fail("Vote account is not an active epoch vote account.");
  }
  if (evidence.delinquent) {
    return fail("Validator is currently delinquent.", evidence.nodePubkey);
  }
  if (
    evidence.commission === null ||
    !Number.isFinite(evidence.commission) ||
    evidence.commission < 0 ||
    evidence.commission > 100
  ) {
    return fail("Validator commission could not be verified.");
  }
  if (now - evidence.dataFetchedAt > maxAge) {
    return fail("Eligibility evidence is stale; re-read mainnet before staking.");
  }

  return {
    ...base,
    verified: true,
    validator_identity: evidence.nodePubkey,
    eligible_for_delegation: true,
    commission: evidence.commission,
    delinquent: false,
    reason: null,
  };
}

/** Convenience for UI: an eligibility result that has not been requested yet. */
export function unverifiedEligibility(votePubkey: string): EligibilityResult {
  return {
    verified: false,
    network: "solana-mainnet",
    votePubkey,
    validator_identity: null,
    eligible_for_delegation: false,
    commission: null,
    delinquent: null,
    verification_timestamp: new Date(0).toISOString(),
    reason: "Eligibility has not been verified yet.",
  };
}
