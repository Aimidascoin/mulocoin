import { describe, expect, it } from "vitest";
import { deriveValidatorAlerts, snapshotWasEligible } from "./alerts";
import { scoreValidator } from "./scoring";
import type { ValidatorRawData, ValidatorSnapshot } from "./types";

const NOW = 1_700_000_000_000;
const VOTE = "Vote1111111111111111111111111111111111111111";
const ctx = { networkStakeLamports: 400_000_000_000_000, now: NOW };

function validator(overrides: Partial<ValidatorRawData> = {}): ValidatorRawData {
  return {
    votePubkey: VOTE,
    nodePubkey: "Node1111111111111111111111111111111111111111",
    name: "Test Validator",
    commission: 5,
    activatedStakeLamports: 10_000_000_000,
    epochCredits: [[100, 431_000, 0]],
    lastVote: 1,
    epochVoteAccount: true,
    delinquent: false,
    uptimePct: 99.9,
    skipRatePct: 1,
    estimatedApyPct: 7,
    dataFreshnessMs: 1_000,
    source: "rpc+stakewiz",
    sources: ["rpc", "stakewiz"],
    ...overrides,
  };
}

function previous(overrides: Partial<ValidatorSnapshot> = {}): ValidatorSnapshot {
  return {
    timestamp: NOW - 24 * 60 * 60 * 1000,
    methodologyVersion: "SOLMINER-SCORE-1.0",
    votePubkey: VOTE,
    nodePubkey: "Node1111111111111111111111111111111111111111",
    name: "Test Validator",
    commission: 5,
    activatedStakeLamports: 10_000_000_000,
    delinquent: false,
    epochVoteAccount: true,
    uptimePct: 99.9,
    skipRatePct: 1,
    netApyPct: 6.65,
    score: 0,
    confidence: "HIGH",
    source: "rpc+stakewiz",
    ...overrides,
  };
}

function derive(
  v: Partial<ValidatorRawData> = {},
  p: Partial<ValidatorSnapshot> | null = {}
) {
  const raw = validator(v);
  const score = scoreValidator(raw, ctx);
  const prev = p === null ? null : previous({ score: score.total, ...p });
  const alerts = deriveValidatorAlerts({
    validator: raw,
    score,
    previous: prev,
    label: raw.name ?? raw.votePubkey,
    now: NOW,
  });
  return { score, alerts, types: alerts.map((a) => a.type) };
}

describe("monitoring alert derivation", () => {
  it("raises no alerts on a first observation", () => {
    expect(derive({}, null).alerts).toEqual([]);
    expect(derive({ delinquent: true }, null).alerts).toEqual([]);
    expect(derive({ commission: 101 }, null).alerts).toEqual([]);
  });

  it("raises CRITICAL when a validator becomes delinquent", () => {
    const { alerts } = derive({ delinquent: true });
    expect(alerts).toHaveLength(1);
    expect(alerts[0].type).toBe("DELINQUENT");
    expect(alerts[0].level).toBe("CRITICAL");
    expect(alerts[0].message).toMatch(/delinquent/i);
  });

  it("does not repeat a delinquency alert while it persists", () => {
    expect(derive({ delinquent: true }, { delinquent: true }).alerts).toEqual([]);
  });

  it("raises an INFORMATION alert when a delinquent validator recovers", () => {
    const { alerts } = derive({ delinquent: false }, { delinquent: true });
    expect(alerts.map((a) => a.type)).toContain("RECOVERED");
    expect(alerts.find((a) => a.type === "RECOVERED")?.level).toBe(
      "INFORMATION"
    );
  });

  it("raises CRITICAL when a previously eligible validator fails the policy", () => {
    const { alerts } = derive({ commission: 101 });
    expect(alerts.map((a) => a.type)).toContain("ELIGIBILITY_FAILED");
    expect(
      alerts.find((a) => a.type === "ELIGIBILITY_FAILED")?.level
    ).toBe("CRITICAL");
  });

  it("does not repeat an eligibility alert while it persists", () => {
    const { alerts } = derive(
      { commission: 101, epochVoteAccount: false },
      { commission: 101, epochVoteAccount: false }
    );
    expect(alerts.map((a) => a.type)).not.toContain("ELIGIBILITY_FAILED");
  });

  it("treats a missing epoch vote account as previously ineligible", () => {
    expect(snapshotWasEligible(previous())).toBe(true);
    expect(
      snapshotWasEligible(previous({ epochVoteAccount: false }))
    ).toBe(false);
    expect(snapshotWasEligible(previous({ activatedStakeLamports: 0 }))).toBe(
      false
    );
    expect(snapshotWasEligible(previous({ delinquent: true }))).toBe(false);
  });

  it("raises a WARNING on a commission increase above the threshold", () => {
    const { alerts } = derive({ commission: 10 }, { commission: 5 });
    const alert = alerts.find((a) => a.type === "COMMISSION_INCREASE");
    expect(alert?.level).toBe("WARNING");
    expect(alert?.message).toContain("5%");
    expect(alert?.message).toContain("10%");
  });

  it("raises an INFORMATION alert on a commission decrease", () => {
    const { types } = derive({ commission: 2 }, { commission: 5 });
    expect(types).toContain("COMMISSION_IMPROVEMENT");
  });

  it("ignores sub-threshold commission noise", () => {
    const { types } = derive({ commission: 5.25 }, { commission: 5 });
    expect(types).not.toContain("COMMISSION_INCREASE");
    expect(types).not.toContain("COMMISSION_IMPROVEMENT");
  });

  it("raises a WARNING on a material skip-rate increase", () => {
    const { alerts } = derive({ skipRatePct: 9 }, { skipRatePct: 1 });
    expect(alerts.find((a) => a.type === "SKIP_RATE_INCREASE")?.level).toBe(
      "WARNING"
    );
  });

  it("warns about stale evidence", () => {
    const { alerts } = derive({ dataFreshnessMs: 25 * 60 * 60 * 1000 });
    expect(alerts.find((a) => a.type === "DATA_STALE")?.level).toBe("WARNING");
  });

  it("raises SCORE_DROP and SCORE_IMPROVEMENT across the threshold", () => {
    const base = derive().score.total;
    expect(
      derive({}, { score: base + 6 }).types
    ).toContain("SCORE_DROP");
    expect(
      derive({}, { score: base - 6 }).types
    ).toContain("SCORE_IMPROVEMENT");
  });

  it("ignores small score movements", () => {
    const base = derive().score.total;
    const { types } = derive({}, { score: base + 4 });
    expect(types).not.toContain("SCORE_DROP");
    expect(types).not.toContain("SCORE_IMPROVEMENT");
  });

  it("raises STAKE_CHANGE for a 10%+ delegated-stake move", () => {
    const { alerts } = derive(
      { activatedStakeLamports: 12_000_000_000 },
      { activatedStakeLamports: 10_000_000_000 }
    );
    expect(alerts.find((a) => a.type === "STAKE_CHANGE")?.message).toMatch(
      /20\.0%/
    );
  });

  it("stamps every alert with the validator key and a timestamp", () => {
    const { alerts } = derive({ delinquent: true });
    for (const alert of alerts) {
      expect(alert.votePubkey).toBe(VOTE);
      expect(alert.timestamp).toBe(NOW);
      expect(alert.id).toContain(VOTE);
    }
  });
});
