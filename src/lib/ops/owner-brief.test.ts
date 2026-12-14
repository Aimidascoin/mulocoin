import { describe, expect, it } from "vitest";
import { detectAnomalies, buildOwnerBrief, type OwnerBriefInput } from "./owner-brief";
import { summarizeFunnel, EMPTY_FUNNEL_DOC } from "./funnel";

const NOW = Date.UTC(2026, 10, 29, 12, 0, 0);

function baseInput(overrides: Partial<OwnerBriefInput> = {}): OwnerBriefInput {
  return {
    now: NOW,
    tradingEnabled: true,
    sourceHealth: [{ source: "rpc", ok: true, at: NOW }],
    intelligenceLastRun: NOW - 12 * 60 * 60 * 1000,
    intelligenceAlerts: 0,
    durableStore: true,
    redisConfigured: true,
    alertsConfigured: true,
    cronSecretConfigured: true,
    funnel7d: summarizeFunnel({ ...EMPTY_FUNNEL_DOC, days: {} }, NOW, 7),
    funnel30d: summarizeFunnel({ ...EMPTY_FUNNEL_DOC, days: {} }, NOW, 30),
    rewards: {
      configured: true,
      poolUsedToday: 100,
      poolCap: 10_000,
      outstandingMulo: 1_000,
      pendingRedemptions: 0,
      treasuryMulo: 4_590_000,
    },
    curveProgressPct: 12.5,
    ...overrides,
  };
}

describe("detectAnomalies", () => {
  it("reports nothing for a healthy baseline with no traffic yet", () => {
    // Empty funnel (0 page views) must not trigger conversion warnings.
    expect(detectAnomalies(baseInput())).toEqual([]);
  });

  it("flags disabled trading as critical and sorts it first", () => {
    const anomalies = detectAnomalies(
      baseInput({
        tradingEnabled: false,
        alertsConfigured: false,
      })
    );
    expect(anomalies[0].code).toBe("TRADING_DISABLED");
    expect(anomalies[0].severity).toBe("critical");
    expect(anomalies.map((a) => a.code)).toContain("ALERTS_NOT_CONFIGURED");
  });

  it("flags missing durable storage and cron secret", () => {
    const codes = detectAnomalies(
      baseInput({ durableStore: false, redisConfigured: false, cronSecretConfigured: false })
    ).map((a) => a.code);
    expect(codes).toContain("STORE_NOT_DURABLE");
    expect(codes).toContain("CRON_SECRET_MISSING");
  });

  it("flags stale monitoring and never-run monitoring", () => {
    expect(
      detectAnomalies(baseInput({ intelligenceLastRun: NOW - 4 * 24 * 60 * 60 * 1000 }))[0].code
    ).toBe("MONITORING_STALE");
    expect(detectAnomalies(baseInput({ intelligenceLastRun: null }))[0].code).toBe(
      "MONITORING_NEVER_RUN"
    );
  });

  it("uses only the latest health entry per source", () => {
    const anomalies = detectAnomalies(
      baseInput({
        sourceHealth: [
          { source: "stakewiz", ok: false, at: NOW - 3_600_000 },
          { source: "stakewiz", ok: true, at: NOW },
          { source: "rpc", ok: false, at: NOW - 3_600_000 },
          { source: "rpc", ok: true, at: NOW },
        ],
      })
    );
    expect(anomalies).toEqual([]);
  });

  it("flags rewards liability above 80% of treasury as critical", () => {
    const anomalies = detectAnomalies(
      baseInput({
        rewards: {
          configured: true,
          poolUsedToday: 0,
          poolCap: 10_000,
          outstandingMulo: 4_000_000,
          pendingRedemptions: 2,
          treasuryMulo: 4_590_000,
        },
      })
    );
    expect(anomalies.map((a) => a.code)).toContain("REWARDS_LIABILITY_HIGH");
    expect(anomalies.map((a) => a.code)).toContain("PENDING_REDEMPTIONS");
  });

  it("warns only when the latest run cost spikes past twice the trailing median", () => {
    const trend = {
      latestDurationMs: 9000,
      medianDurationMs: 3000,
      priorSamples: 5,
      ratio: 3,
    };
    const spike = detectAnomalies(baseInput({ runCostTrend: trend })).find(
      (a) => a.code === "COST_SPIKE"
    );
    expect(spike?.severity).toBe("warning");

    expect(
      detectAnomalies(baseInput({ runCostTrend: { ...trend, ratio: 1.9 } })).map(
        (a) => a.code
      )
    ).not.toContain("COST_SPIKE");
    expect(
      detectAnomalies(
        baseInput({ runCostTrend: { ...trend, medianDurationMs: null, ratio: null } })
      ).map((a) => a.code)
    ).not.toContain("COST_SPIKE");
    expect(
      detectAnomalies(baseInput({ runCostTrend: null })).map((a) => a.code)
    ).not.toContain("COST_SPIKE");
  });

  it("warns only when measured run cost exceeds configured budget caps", () => {
    const cost = {
      durationMs: 9000,
      rpcCalls: 1,
      enrichmentBytes: 1000,
      validatorsAnalysed: 678,
      storeDocBytes: 5_000_000,
    };
    const budget = { maxDurationMs: 5000, maxStoreDocBytes: 1_000_000 };
    const hit = detectAnomalies(baseInput({ latestRunCost: cost, costBudget: budget })).find(
      (a) => a.code === "COST_BUDGET_EXCEEDED"
    );
    expect(hit?.severity).toBe("warning");
    expect(hit?.detail).toMatch(/duration/);

    // Unset caps (null) never fire, however large the run.
    expect(
      detectAnomalies(
        baseInput({
          latestRunCost: cost,
          costBudget: { maxDurationMs: null, maxStoreDocBytes: null },
        })
      ).map((a) => a.code)
    ).not.toContain("COST_BUDGET_EXCEEDED");
    // Under budget: no fire.
    expect(
      detectAnomalies(
        baseInput({
          latestRunCost: { ...cost, durationMs: 100, storeDocBytes: 10 },
          costBudget: budget,
        })
      ).map((a) => a.code)
    ).not.toContain("COST_BUDGET_EXCEEDED");
  });

  it("flags rewards drift as critical only when reconciliation reports drift", () => {
    const healthy = {
      status: "ok" as const,
      checks: {
        paidMatchesCounter: true,
        pendingWithinOutstanding: true,
        treasuryCoversOutstanding: true,
      },
      drift: [] as string[],
    };
    expect(
      detectAnomalies(baseInput({ rewardsReconciliation: healthy })).map((a) => a.code)
    ).not.toContain("REWARDS_DRIFT");
    expect(
      detectAnomalies(baseInput({ rewardsReconciliation: null })).map((a) => a.code)
    ).not.toContain("REWARDS_DRIFT");

    const drifted = detectAnomalies(
      baseInput({
        rewardsReconciliation: {
          ...healthy,
          status: "drift" as const,
          checks: { ...healthy.checks, paidMatchesCounter: false },
          drift: ["Paid redemption records sum to 400 MULO but the counter reads 500 MULO."],
        },
      })
    ).find((a) => a.code === "REWARDS_DRIFT");
    expect(drifted?.severity).toBe("critical");
    expect(drifted?.detail).toMatch(/counter reads 500/);
  });

  it("flags low wallet conversion only with enough traffic", () => {
    const busy = summarizeFunnel(
      {
        version: 1,
        updatedAt: NOW,
        days: {
          "2026-11-29": { events: { page_view: 100 }, pages: { "/": 100 }, hasReferral: 0 },
        },
      },
      NOW,
      7
    );
    const codes = detectAnomalies(baseInput({ funnel7d: busy })).map((a) => a.code);
    expect(codes).toContain("LOW_WALLET_CONVERSION");
    expect(codes).toContain("NO_STAKE_CONFIRMATIONS");
  });

  it("warns above 5% source divergence and escalates above 20%", () => {
    const stats = {
      compared: 200,
      divergent: 30,
      rate: 0.15,
      maxDeltaPct: 5,
      coverage: 0.98,
      stakewizReturned: 900,
    };
    const warning = detectAnomalies(baseInput({ sourceDivergence: stats })).find(
      (a) => a.code === "SOURCE_DIVERGENCE"
    );
    expect(warning?.severity).toBe("warning");

    const critical = detectAnomalies(
      baseInput({ sourceDivergence: { ...stats, divergent: 60, rate: 0.3 } })
    ).find((a) => a.code === "SOURCE_DIVERGENCE");
    expect(critical?.severity).toBe("critical");
  });

  it("ignores divergence on too-small samples and when unmeasured", () => {
    const small = {
      compared: 10,
      divergent: 10,
      rate: 1,
      maxDeltaPct: 50,
      coverage: 1,
      stakewizReturned: 10,
    };
    expect(
      detectAnomalies(baseInput({ sourceDivergence: small })).map((a) => a.code)
    ).not.toContain("SOURCE_DIVERGENCE");
    expect(
      detectAnomalies(baseInput({ sourceDivergence: null })).map((a) => a.code)
    ).not.toContain("SOURCE_DIVERGENCE");
    // Healthy baseline stays clean when divergence is unmeasured (undefined).
    expect(detectAnomalies(baseInput())).toEqual([]);
    // Impossible delta (unit-corrupted pre-fix measurement) is ignored.
    expect(
      detectAnomalies(
        baseInput({
          sourceDivergence: { ...small, compared: 247, divergent: 156, rate: 0.63, maxDeltaPct: 9900 },
        })
      ).map((a) => a.code)
    ).not.toContain("SOURCE_DIVERGENCE");
  });
});

describe("buildOwnerBrief", () => {
  it("creates a versioned brief with counts and a next action", () => {
    const brief = buildOwnerBrief(baseInput({ tradingEnabled: false }));
    expect(brief.methodology).toBe("OWNER-BRIEF-1.0");
    expect(brief.counts.critical).toBe(1);
    expect(brief.recommendations.length).toBeGreaterThan(0);
  });
});
