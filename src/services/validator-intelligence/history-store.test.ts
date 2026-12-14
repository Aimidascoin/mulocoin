import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import os from "node:os";
import path from "node:path";
import type { ValidatorSnapshot } from "@/lib/intelligence/types";

type Store = (typeof import("./history-store"))["intelligenceStore"];

let store: Store;
const VOTE = "Vote1111111111111111111111111111111111111111";
const OTHER = "Vote2222222222222222222222222222222222222222";

beforeAll(async () => {
  process.env.SOLMINER_INTELLIGENCE_STORE = path.join(
    os.tmpdir(),
    `solminer-intelligence-test-${process.pid}-${Date.now()}.json`
  );
  ({ intelligenceStore: store } = await import("./history-store"));
});

beforeEach(async () => {
  await store.reset();
});

function snapshot(
  votePubkey: string,
  timestamp: number,
  overrides: Partial<ValidatorSnapshot> = {}
): ValidatorSnapshot {
  return {
    timestamp,
    methodologyVersion: "SOLMINER-SCORE-1.0",
    votePubkey,
    nodePubkey: "Node1111111111111111111111111111111111111111",
    name: "Test",
    commission: 5,
    activatedStakeLamports: 1_000_000_000,
    delinquent: false,
    epochVoteAccount: true,
    uptimePct: 99.9,
    skipRatePct: 1,
    netApyPct: 6.65,
    score: 80,
    confidence: "HIGH",
    source: "rpc+stakewiz",
    ...overrides,
  };
}

describe("SOLMINER intelligence database adapter", () => {
  it("stores snapshots and reports status", async () => {
    const now = Date.now();
    const result = await store.appendSnapshots([snapshot(VOTE, now)], {
      runAt: now,
      source: "rpc+stakewiz",
      sourceOk: true,
    });
    expect(result.added).toBe(1);
    const status = await store.getStatus();
    expect(status.snapshots).toBe(1);
    expect(status.validatorsTracked).toBe(1);
    expect(status.runs).toBe(1);
    expect(status.lastRun).toBe(now);
    expect(status.sourceHealth[0].ok).toBe(true);
  });

  it("persists per-run cost stats on the source-health entry", async () => {
    const now = Date.now();
    const cost = {
      durationMs: 1234,
      rpcCalls: 1,
      enrichmentBytes: 456_789,
      validatorsAnalysed: 678,
    };
    await store.appendSnapshots([snapshot(VOTE, now)], {
      runAt: now,
      source: "rpc+stakewiz",
      sourceOk: true,
      cost,
    });
    const status = await store.getStatus();
    expect(status.sourceHealth[0].cost).toEqual(cost);
    expect(status.storeWriteBytes).toBeGreaterThan(0);
    expect(await store.documentBytes()).toBeGreaterThan(0);
  });

  it("returns single-read recommendation context (history + latest recommendations)", async () => {
    const now = Date.now();
    const weekMs = 7 * 24 * 60 * 60 * 1000;
    await store.appendSnapshots(
      [snapshot(VOTE, now), snapshot(VOTE, now + weekMs)],
      { runAt: now, source: "rpc+stakewiz", sourceOk: true }
    );
    const rec = (id: string, timestamp: number, score: number) => ({
      id,
      timestamp,
      profile: "BALANCED",
      votePubkey: VOTE,
      methodologyVersion: "SOLMINER-SCORE-1.0",
      score,
      confidence: "HIGH" as const,
      commission: 5,
      netApyPct: 7,
      alternatives: [],
    });
    await store.appendRecommendation(rec("r1", now, 80));
    await store.appendRecommendation(rec("r2", now + 1000, 81));

    const ctx = await store.getRecommendationContext();
    expect(ctx.history).toHaveLength(2);
    expect(ctx.recommendations.map((r) => r.id)).toEqual(["r2", "r1"]);
  });

  it("deduplicates snapshots taken within six hours", async () => {
    const now = Date.now();
    await store.appendSnapshots([snapshot(VOTE, now)], {
      runAt: now,
      source: "rpc",
      sourceOk: true,
    });
    const second = await store.appendSnapshots(
      [snapshot(VOTE, now + 60_000)],
      { runAt: now + 60_000, source: "rpc", sourceOk: true }
    );
    expect(second.added).toBe(0);
    const third = await store.appendSnapshots(
      [snapshot(VOTE, now + 7 * 60 * 60 * 1000)],
      { runAt: now + 7 * 60 * 60 * 1000, source: "rpc", sourceOk: true }
    );
    expect(third.added).toBe(1);
  });

  it("filters history by validator and window", async () => {
    const now = Date.now();
    await store.appendSnapshots(
      [
        snapshot(VOTE, now - 40 * 24 * 60 * 60 * 1000),
        snapshot(VOTE, now - 2 * 24 * 60 * 60 * 1000),
        snapshot(OTHER, now - 2 * 24 * 60 * 60 * 1000),
      ],
      { runAt: now, source: "rpc", sourceOk: true }
    );
    const last30 = await store.getHistory(VOTE, 30);
    expect(last30).toHaveLength(1);
    const all = await store.getAllHistory(60);
    expect(all).toHaveLength(3);
  });

  it("returns the latest snapshot per validator", async () => {
    const now = Date.now();
    await store.appendSnapshots(
      [
        snapshot(VOTE, now - 10 * 60 * 60 * 1000, { score: 70 }),
        snapshot(VOTE, now, { score: 90 }),
      ],
      { runAt: now, source: "rpc", sourceOk: true }
    );
    const latest = await store.getLatestByValidator();
    expect(latest.get(VOTE)?.score).toBe(90);
  });

  it("stores alerts newest-first", async () => {
    const now = Date.now();
    await store.appendAlerts([
      {
        id: "a1",
        level: "WARNING",
        votePubkey: VOTE,
        type: "SCORE_DROP",
        message: "drop",
        evidence: {},
        timestamp: now - 1000,
      },
      {
        id: "a2",
        level: "CRITICAL",
        votePubkey: VOTE,
        type: "DELINQUENT",
        message: "delinquent",
        evidence: {},
        timestamp: now,
      },
    ]);
    const alerts = await store.getAlerts(10);
    expect(alerts).toHaveLength(2);
    expect(alerts[0].id).toBe("a2");
  });

  it("records and returns recommendation history", async () => {
    await store.appendRecommendation({
      id: "rec-1",
      timestamp: Date.now(),
      profile: "BALANCED",
      votePubkey: VOTE,
      methodologyVersion: "SOLMINER-SCORE-1.0",
      score: 82,
      confidence: "HIGH",
      commission: 5,
      netApyPct: 6.65,
      alternatives: [OTHER],
    });
    const recs = await store.getRecommendations(10);
    expect(recs).toHaveLength(1);
    expect(recs[0].votePubkey).toBe(VOTE);
    expect(recs[0].methodologyVersion).toBe("SOLMINER-SCORE-1.0");
  });

  it("resets cache and persisted file cleanly", async () => {
    const now = Date.now();
    await store.appendSnapshots([snapshot(VOTE, now)], {
      runAt: now,
      source: "rpc",
      sourceOk: true,
    });
    // Reset clears cache + file; a fresh module instance must start empty.
    await store.reset();
    const status = await store.getStatus();
    expect(status.snapshots).toBe(0);
    expect(status.runs).toBe(0);
  });
});
