import { describe, expect, it } from "vitest";
import {
  AUDIT_FRESHNESS_MS,
  evaluateChartAudit,
  type AuditInput,
} from "./audit";
import { diffAlerts } from "./alerts";

const NOW = 1_700_000_000_000;

function baseInput(overrides: Partial<AuditInput> = {}): AuditInput {
  return {
    checkedAt: NOW,
    demoMode: false,
    market: {
      status: "ready",
      source: "pumpfun",
      priceSol: 2.8e-8,
      priceUsd: 2e-6,
      updatedAt: NOW - 1_000,
    },
    candles: {
      status: "ready",
      source: "onchain",
      interval: "1m",
      intervalSec: 60,
      count: 140,
      lastTime: NOW - 20_000,
      lastClose: 2.8e-8,
    },
    positions: null,
    telemetry: { candle: null, staking: null },
    ...overrides,
  };
}

describe("chart audit evaluator", () => {
  it("grades fully live, fresh chart data as LIVE with no alerts", () => {
    const result = evaluateChartAudit(baseInput());
    expect(result.verdict).toBe("live");
    expect(result.alerts).toHaveLength(0);
    expect(result.checks.every((c) => c.severity === "ok")).toBe(true);
    expect(result.sources.market).toBe("pumpfun");
    expect(result.sources.candles).toBe("onchain");
  });

  it("treats demo mode as a critical simulated-data failure", () => {
    const result = evaluateChartAudit(baseInput({ demoMode: true }));
    expect(result.verdict).toBe("critical");
    expect(result.alerts.some((a) => a.kind === "simulated")).toBe(true);
  });

  it("flags a demo market or candle source as simulated", () => {
    const marketDemo = evaluateChartAudit(
      baseInput({
        market: { ...baseInput().market!, source: "demo", priceSol: 1 },
      })
    );
    expect(marketDemo.alerts.some((a) => a.id === "market-source" && a.kind === "simulated")).toBe(true);

    const candleDemo = evaluateChartAudit(
      baseInput({
        candles: { ...baseInput().candles!, source: "demo" },
      })
    );
    expect(candleDemo.verdict).toBe("critical");
    expect(candleDemo.alerts.some((a) => a.id === "candle-feed" && a.kind === "simulated")).toBe(true);
  });

  it("flags missing market and empty candles as no-live-data", () => {
    const result = evaluateChartAudit(
      baseInput({
        market: null,
        candles: { ...baseInput().candles!, count: 0 },
      })
    );
    expect(result.alerts.some((a) => a.id === "market-source" && a.kind === "no-live-data")).toBe(true);
    expect(result.alerts.some((a) => a.id === "candle-feed" && a.kind === "no-live-data")).toBe(true);
  });

  it("flags a stale market read", () => {
    const result = evaluateChartAudit(
      baseInput({
        market: {
          ...baseInput().market!,
          updatedAt: NOW - AUDIT_FRESHNESS_MS - 1,
        },
      })
    );
    expect(result.alerts.some((a) => a.id === "market-freshness" && a.kind === "stale")).toBe(true);
    expect(result.verdict).toBe("degraded");
  });

  it("allows a candle timestamp up to one interval of slack", () => {
    const result = evaluateChartAudit(
      baseInput({
        candles: { ...baseInput().candles!, lastTime: NOW - 70_000 },
      })
    );
    // 1m interval + 20s window = 80s slack, so 70s is still fresh.
    expect(result.alerts.some((a) => a.id === "candle-feed")).toBe(false);
  });

  it("flags a candle that is older than its interval plus the freshness window", () => {
    const result = evaluateChartAudit(
      baseInput({
        candles: { ...baseInput().candles!, lastTime: NOW - 90_000 },
      })
    );
    expect(result.alerts.some((a) => a.id === "candle-feed" && a.kind === "stale")).toBe(true);
  });

  it("flags a chart whose last close disagrees with the fresh read", () => {
    const result = evaluateChartAudit(
      baseInput({
        telemetry: {
          candle: {
            interval: "1m",
            intervalSec: 60,
            lastClose: 9e-8, // far from the feed's 2.8e-8
            lastTime: NOW - 2_000,
            updatedAt: NOW - 1_000,
          },
          staking: null,
        },
      })
    );
    expect(result.alerts.some((a) => a.id === "candle-match" && a.kind === "mismatch")).toBe(true);
  });

  it("does not cross-check a chart on a different interval", () => {
    const result = evaluateChartAudit(
      baseInput({
        telemetry: {
          candle: {
            interval: "1D",
            intervalSec: 86400,
            lastClose: 9e-8,
            lastTime: NOW - 2_000,
            updatedAt: NOW - 1_000,
          },
          staking: null,
        },
      })
    );
    expect(result.alerts.some((a) => a.id === "candle-match")).toBe(false);
  });

  it("flags staking balances that disagree with the fresh read", () => {
    const result = evaluateChartAudit(
      baseInput({
        positions: {
          source: "marinade,jito",
          fetchedAt: NOW - 1_000,
          balances: { marinade: 0.1, jito: 0.09 },
        },
        telemetry: {
          candle: null,
          staking: {
            balances: { marinade: 0.5, jito: 0.09 },
            updatedAt: NOW - 1_000,
          },
        },
      })
    );
    expect(result.alerts.some((a) => a.id === "position-match" && a.kind === "mismatch")).toBe(true);
  });

  it("skips position checks cleanly when no wallet is connected", () => {
    const result = evaluateChartAudit(baseInput({ positions: null }));
    expect(result.verdict).toBe("live");
    expect(result.alerts).toHaveLength(0);
  });

  it("does not flag stale staking telemetry when no wallet is connected", () => {
    const result = evaluateChartAudit(
      baseInput({
        positions: null,
        telemetry: {
          candle: null,
          staking: { balances: {}, updatedAt: NOW - 60_000 },
        },
      })
    );
    expect(result.alerts.some((a) => a.id === "refresh-cadence")).toBe(false);
    expect(result.verdict).toBe("live");
  });

  it("flags a mounted chart that has stopped refreshing", () => {
    const result = evaluateChartAudit(
      baseInput({
        telemetry: {
          candle: {
            interval: "1m",
            intervalSec: 60,
            lastClose: 2.8e-8,
            lastTime: NOW - 2_000,
            updatedAt: NOW - 60_000,
          },
          staking: null,
        },
      })
    );
    expect(result.alerts.some((a) => a.id === "refresh-cadence" && a.kind === "stale")).toBe(true);
  });
});

describe("alert transitions", () => {
  const alert = {
    id: "candle-feed",
    kind: "stale" as const,
    severity: "warning" as const,
    title: "Chart data went stale",
    message: "Latest candle is old.",
  };

  it("fires only when an alert first enters and when it exits", () => {
    const first = diffAlerts([], [alert]);
    expect(first.entered).toHaveLength(1);
    expect(first.exited).toHaveLength(0);

    const repeat = diffAlerts([alert], [alert]);
    expect(repeat.entered).toHaveLength(0);
    expect(repeat.exited).toHaveLength(0);

    const resolved = diffAlerts([alert], []);
    expect(resolved.entered).toHaveLength(0);
    expect(resolved.exited).toHaveLength(1);
  });

  it("does not re-notify when only the message changes", () => {
    const changed = { ...alert, message: "A different stale reason." };
    expect(diffAlerts([alert], [changed]).entered).toHaveLength(0);
  });
});
