/**
 * Live mainnet integration test.
 *
 * Skipped by default because it requires network access to Solana mainnet and
 * Stakewiz. Run explicitly:
 *
 *   PowerShell: $env:RUN_LIVE_TESTS="1"; npx vitest run src/services/validator-intelligence/live.integration.test.ts
 *   bash:       RUN_LIVE_TESTS=1 npx vitest run src/services/validator-intelligence/live.integration.test.ts
 *
 * It proves the live data engine, deterministic scoring, monitoring run and
 * eligibility read all work against real chain data. It never signs anything.
 */

import { beforeAll, describe, expect, it } from "vitest";
import os from "node:os";
import path from "node:path";

const live = process.env.RUN_LIVE_TESTS === "1";

beforeAll(() => {
  if (live && !process.env.SOLMINER_INTELLIGENCE_STORE) {
    process.env.SOLMINER_INTELLIGENCE_STORE = path.join(
      os.tmpdir(),
      `solminer-live-integration-${Date.now()}.json`
    );
  }
});

describe.skipIf(!live)("live Solana mainnet integration", () => {
  it(
    "reads real validators and scores them deterministically",
    async () => {
      const { fetchLiveValidators } = await import("./data-source");
      const { scoreValidator } = await import("@/lib/intelligence/scoring");

      const liveData = await fetchLiveValidators();
      expect(liveData.validators.length).toBeGreaterThan(100);
      expect(liveData.networkStakeLamports).toBeGreaterThan(0);
      expect(liveData.fetchedAt).toBeGreaterThan(0);

      const sample = liveData.validators
        .filter((v) => !v.delinquent && v.activatedStakeLamports > 0)
        .slice(0, 25);
      expect(sample.length).toBeGreaterThan(0);

      const ctx = {
        networkStakeLamports: liveData.networkStakeLamports,
        now: liveData.fetchedAt,
      };
      for (const validator of sample) {
        const first = scoreValidator(validator, ctx);
        const second = scoreValidator(validator, ctx);
        expect(first).toEqual(second);
        expect(first.total).toBeGreaterThanOrEqual(0);
        expect(first.total).toBeLessThanOrEqual(100);
        expect(first.methodologyVersion).toBe("SOLMINER-SCORE-1.0");
      }
    },
    240_000
  );

  it(
    "verifies a real vote account on mainnet",
    async () => {
      const { fetchLiveValidators, fetchVoteAccountEvidence } = await import(
        "./data-source"
      );
      const { assessEligibility } = await import(
        "@/lib/intelligence/eligibility"
      );

      const liveData = await fetchLiveValidators();
      const target = liveData.validators.find(
        (v) => !v.delinquent && v.activatedStakeLamports > 0
      );
      expect(target).toBeTruthy();

      const evidence = await fetchVoteAccountEvidence(target!.votePubkey);
      const result = assessEligibility({
        ...evidence,
        expectedVotePubkey: target!.votePubkey,
      });
      expect(result.network).toBe("solana-mainnet");
      expect(result.verified).toBe(true);
      expect(result.votePubkey).toBe(target!.votePubkey);
      expect(result.validator_identity).toBeTruthy();

      // A bogus key must never pass.
      const bogus = await fetchVoteAccountEvidence(
        "11111111111111111111111111111111"
      );
      const bogusResult = assessEligibility({
        ...bogus,
        expectedVotePubkey: "11111111111111111111111111111111",
      });
      expect(bogusResult.verified).toBe(false);
    },
    240_000
  );

  it(
    "runs monitoring, stores snapshots and reports status",
    async () => {
      const { runMonitoring, getMonitoringStatus } = await import(
        "./monitoring-service"
      );
      const summary = await runMonitoring();
      expect(summary.validators).toBeGreaterThan(100);
      expect(summary.eligible).toBeGreaterThan(0);
      expect(summary.averageScore).toBeGreaterThan(0);
      expect(summary.averageScore).toBeLessThanOrEqual(100);

      const status = await getMonitoringStatus();
      expect(status.runs).toBeGreaterThanOrEqual(1);
      expect(status.snapshots).toBeGreaterThan(100);
      expect(status.validatorsTracked).toBeGreaterThan(100);
    },
    240_000
  );
});
