import { describe, expect, it } from "vitest";
import {
  assessEligibility,
  MAX_ELIGIBILITY_AGE_MS,
  unverifiedEligibility,
  VOTE_PROGRAM_ID,
  type EligibilityEvidence,
} from "./eligibility";

const VOTE = "Vote1111111111111111111111111111111111111111";
const NODE = "Node1111111111111111111111111111111111111111";
const NOW = 1_700_000_000_000;

function evidence(
  overrides: Partial<EligibilityEvidence> = {}
): EligibilityEvidence {
  return {
    votePubkey: VOTE,
    cluster: "mainnet-beta",
    voteAccountExists: true,
    ownerProgramId: VOTE_PROGRAM_ID,
    nodePubkey: NODE,
    epochVoteAccount: true,
    delinquent: false,
    commission: 5,
    expectedVotePubkey: VOTE,
    dataFetchedAt: NOW,
    now: NOW,
    ...overrides,
  };
}

describe("ValidatorEligibilityService policy", () => {
  it("verifies a healthy mainnet vote account", () => {
    const result = assessEligibility(evidence());
    expect(result.verified).toBe(true);
    expect(result.eligible_for_delegation).toBe(true);
    expect(result.network).toBe("solana-mainnet");
    expect(result.votePubkey).toBe(VOTE);
    expect(result.validator_identity).toBe(NODE);
    expect(result.reason).toBeNull();
  });

  it("rejects an invalid public key", () => {
    const result = assessEligibility(evidence({ votePubkey: "not-a-key" }));
    expect(result.verified).toBe(false);
    expect(result.reason).toMatch(/valid Solana address/i);
  });

  it("rejects a vote account that does not match the selection", () => {
    const result = assessEligibility(
      evidence({ expectedVotePubkey: "DifferentVote111111111111111111111111111111" })
    );
    expect(result.verified).toBe(false);
    expect(result.reason).toMatch(/does not match/i);
  });

  it("rejects the wrong cluster", () => {
    const result = assessEligibility(evidence({ cluster: "devnet" }));
    expect(result.verified).toBe(false);
    expect(result.reason).toMatch(/expected mainnet-beta/i);
  });

  it("rejects an unknown cluster", () => {
    expect(assessEligibility(evidence({ cluster: null })).verified).toBe(false);
  });

  it("rejects a non-existent vote account", () => {
    const result = assessEligibility(evidence({ voteAccountExists: false }));
    expect(result.verified).toBe(false);
    expect(result.reason).toMatch(/does not exist/i);
  });

  it("rejects an account not owned by the vote program", () => {
    const result = assessEligibility(
      evidence({ ownerProgramId: "11111111111111111111111111111111" })
    );
    expect(result.verified).toBe(false);
    expect(result.reason).toMatch(/Vote program/i);
  });

  it("rejects a missing or invalid validator identity", () => {
    expect(assessEligibility(evidence({ nodePubkey: null })).verified).toBe(false);
    expect(assessEligibility(evidence({ nodePubkey: "bad" })).verified).toBe(false);
  });

  it("rejects an inactive epoch vote account", () => {
    const result = assessEligibility(evidence({ epochVoteAccount: false }));
    expect(result.verified).toBe(false);
    expect(result.reason).toMatch(/epoch vote account/i);
  });

  it("rejects a delinquent validator and surfaces the identity", () => {
    const result = assessEligibility(evidence({ delinquent: true }));
    expect(result.verified).toBe(false);
    expect(result.delinquent).toBe(true);
    expect(result.validator_identity).toBe(NODE);
    expect(result.reason).toMatch(/delinquent/i);
  });

  it("rejects an unverifiable commission", () => {
    expect(assessEligibility(evidence({ commission: null })).verified).toBe(false);
    expect(assessEligibility(evidence({ commission: Number.NaN })).verified).toBe(
      false
    );
    expect(assessEligibility(evidence({ commission: 101 })).verified).toBe(false);
  });

  it("rejects stale eligibility evidence", () => {
    const result = assessEligibility(
      evidence({ dataFetchedAt: NOW - MAX_ELIGIBILITY_AGE_MS - 1 })
    );
    expect(result.verified).toBe(false);
    expect(result.reason).toMatch(/stale/i);
  });

  it("fails safely when evidence is missing (defaults to unverified)", () => {
    const result = unverifiedEligibility(VOTE);
    expect(result.verified).toBe(false);
    expect(result.eligible_for_delegation).toBe(false);
    expect(result.reason).toMatch(/not been verified/i);
  });

  it("always returns a structured, timestamped result", () => {
    const result = assessEligibility(evidence());
    expect(result.verification_timestamp).toBe(new Date(NOW).toISOString());
    expect(typeof result.eligible_for_delegation).toBe("boolean");
  });
});
