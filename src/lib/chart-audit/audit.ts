/**
 * Pure, framework-free chart provenance auditor.
 *
 * The in-app "AI agent" does exactly one job: prove that every chart is fed by
 * a live mainnet read, never a simulation, and that the read is fresh. It has
 * no opinions about price or yield — it only grades data integrity.
 *
 * Everything here is a pure function so the verdict can be unit-tested without
 * a browser, a wallet, or a network connection.
 */

export type AuditSeverity = "ok" | "warning" | "critical";

export type AuditKind =
  | "simulated"
  | "no-live-data"
  | "stale"
  | "mismatch";

export interface AuditCheck {
  id: string;
  label: string;
  severity: AuditSeverity;
  detail: string;
  source: string;
  kind?: AuditKind;
}

export interface AuditAlert {
  id: string;
  kind: AuditKind;
  severity: Exclude<AuditSeverity, "ok">;
  title: string;
  message: string;
}

export type AuditVerdict = "live" | "degraded" | "critical";

export interface ChartAudit {
  verdict: AuditVerdict;
  checks: AuditCheck[];
  alerts: AuditAlert[];
  checkedAt: number;
  demoMode: boolean;
  sources: { market: string; candles: string; positions: string };
}

export interface TelemetryCandle {
  interval: string;
  intervalSec: number;
  lastClose: number | null;
  lastTime: number | null;
  updatedAt: number;
}

export interface TelemetryStaking {
  balances: Record<string, number>;
  /** Stake-account pubkeys the growth chart is drawing from, for a cheap
   *  independent re-read instead of scanning every stake account on-chain. */
  nativePubkeys?: string[];
  updatedAt: number;
}

export interface AuditMarketInput {
  status: "ready" | "unavailable" | "error";
  source: string;
  priceSol: number | null;
  priceUsd: number | null;
  updatedAt: number | null;
}

export interface AuditCandlesInput {
  status: "ready" | "unavailable" | "error";
  source: string;
  interval: string;
  intervalSec: number;
  count: number;
  lastTime: number | null;
  lastClose: number | null;
}

export interface AuditPositionInput {
  source: string;
  fetchedAt: number;
  balances: Record<string, number>;
}

export interface AuditInput {
  checkedAt: number;
  demoMode: boolean;
  market: AuditMarketInput | null;
  candles: AuditCandlesInput | null;
  positions: AuditPositionInput | null;
  telemetry: {
    candle: TelemetryCandle | null;
    staking: TelemetryStaking | null;
  };
}

/** A live read older than this is "stale". Polls are 3s, so 20s is generous. */
export const AUDIT_FRESHNESS_MS = 20_000;
/** A chart that has not reported a refresh in this long is "stale". */
export const AUDIT_TELEMETRY_MS = 12_000;
export const CANDLE_CLOSE_REL_TOL = 0.01; // 1% between chart close and fresh feed
export const BALANCE_TOLERANCE_REL = 0.02; // 2% between chart balance and fresh read
export const BALANCE_TOLERANCE_SOL = 1e-5;

function check(
  id: string,
  label: string,
  severity: AuditSeverity,
  detail: string,
  source: string,
  kind?: AuditKind
): AuditCheck {
  return { id, label, severity, detail, source, kind };
}

function isDemo(source: string | null | undefined): boolean {
  return (source ?? "").toLowerCase().includes("demo");
}

function isFresh(at: number | null, maxAgeMs: number, now: number): boolean {
  if (at === null || !Number.isFinite(at)) return false;
  const age = now - at;
  return age >= -5000 && age <= maxAgeMs;
}

function finite(value: number | null | undefined): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

/**
 * Grade one auditor snapshot. Returns the verdict, the individual checks and
 * the *currently active* alerts. Alert transitions (enter/exit) are handled by
 * `diffAlerts` so notifications fire once, on entry, not every 3 seconds.
 */
export function evaluateChartAudit(input: AuditInput): ChartAudit {
  const now = input.checkedAt;
  const checks: AuditCheck[] = [];

  // 1. Runtime simulation switch — the hardest fail. If demo mode is on, any
  //    "live" label on a chart is a lie, regardless of what the feeds return.
  checks.push(
    input.demoMode
      ? check(
          "demo-mode",
          "Simulation switch",
          "critical",
          "Demo mode is enabled. Charts may be driven by simulated data.",
          "runtime config",
          "simulated"
        )
      : check(
          "demo-mode",
          "Simulation switch",
          "ok",
          "Demo mode is off — the simulation path cannot run.",
          "runtime config"
        )
  );

  // 2. Market feed provenance.
  if (!input.market) {
    checks.push(
      check(
        "market-source",
        "Market feed",
        "critical",
        "No market read returned — charts have no live price source.",
        "market API",
        "no-live-data"
      )
    );
  } else {
    const m = input.market;
    if (isDemo(m.source)) {
      checks.push(
        check(
          "market-source",
          "Market feed",
          "critical",
          "Market feed reported demo data.",
          m.source,
          "simulated"
        )
      );
    } else if (
      m.status !== "ready" ||
      m.source === "none" ||
      !(finite(m.priceSol) && m.priceSol > 0) ||
      !(finite(m.priceUsd) && m.priceUsd > 0)
    ) {
      checks.push(
        check(
          "market-source",
          "Market feed",
          "warning",
          "Market feed returned no live price.",
          m.source || "market API",
          "no-live-data"
        )
      );
    } else {
      checks.push(
        check(
          "market-source",
          "Market feed",
          "ok",
          `Live price read from ${m.source}.`,
          m.source
        )
      );
    }
    checks.push(
      isFresh(m.updatedAt, AUDIT_FRESHNESS_MS, now)
        ? check("market-freshness", "Market freshness", "ok", "Fresh mainnet read.", m.source)
        : check(
            "market-freshness",
            "Market freshness",
            "warning",
            "Market read is older than the freshness window.",
            m.source || "market API",
            "stale"
          )
    );
  }

  // 3. Candle feed — the chart itself. A candle's own timestamp is the start
  //    of its interval, so allow one interval of slack before calling it stale.
  if (!input.candles) {
    checks.push(
      check(
        "candle-feed",
        "MULO candles",
        "warning",
        "No candle read returned for the chart.",
        "candles API",
        "no-live-data"
      )
    );
  } else {
    const c = input.candles;
    const candleStaleAfter = c.intervalSec * 1000 + AUDIT_FRESHNESS_MS;
    if (isDemo(c.source)) {
      checks.push(
        check(
          "candle-feed",
          "MULO candles",
          "critical",
          "Candle feed reported demo data.",
          c.source,
          "simulated"
        )
      );
    } else if (c.status !== "ready" || c.count === 0) {
      checks.push(
        check(
          "candle-feed",
          "MULO candles",
          "warning",
          "Candle feed returned no live candles.",
          c.source || "candles API",
          "no-live-data"
        )
      );
    } else if (!isFresh(c.lastTime, candleStaleAfter, now)) {
      checks.push(
        check(
          "candle-feed",
          "MULO candles",
          "warning",
          "Latest candle is older than the freshness window.",
          c.source,
          "stale"
        )
      );
    } else {
      checks.push(
        check(
          "candle-feed",
          "MULO candles",
          "ok",
          `${c.count} live candles from ${c.source}.`,
          c.source
        )
      );
    }
  }

  // 4. What the charts are actually drawing, cross-checked against the fresh
  //    reads above. This catches a chart rendering cached/derived numbers even
  //    when the network read itself is healthy.
  const candleTelemetry = input.telemetry.candle;
  if (
    candleTelemetry &&
    input.candles &&
    candleTelemetry.interval === input.candles.interval &&
    finite(candleTelemetry.lastClose) &&
    finite(input.candles.lastClose) &&
    isFresh(candleTelemetry.updatedAt, AUDIT_TELEMETRY_MS, now)
  ) {
    const tolerance = Math.max(
      Math.abs(input.candles.lastClose) * CANDLE_CLOSE_REL_TOL,
      1e-12
    );
    const differs = Math.abs(candleTelemetry.lastClose - input.candles.lastClose) > tolerance;
    checks.push(
      differs
        ? check(
            "candle-match",
            "Candle chart vs feed",
            "warning",
            "Chart's last close differs from the fresh independent read.",
            "chart telemetry",
            "mismatch"
          )
        : check(
            "candle-match",
            "Candle chart vs feed",
            "ok",
            "Chart matches the fresh candle read.",
            "chart telemetry"
          )
    );
  } else {
    checks.push(
      check(
        "candle-match",
        "Candle chart vs feed",
        "ok",
        "No comparable chart telemetry yet (chart not mounted or different interval).",
        "chart telemetry"
      )
    );
  }

  const stakeTelemetry = input.telemetry.staking;
  if (stakeTelemetry && input.positions) {
    const comparable = Object.entries(stakeTelemetry.balances).filter(([id]) =>
      Object.prototype.hasOwnProperty.call(input.positions!.balances, id)
    );
    if (comparable.length === 0) {
      checks.push(
        check(
          "position-match",
          "Staking chart vs feed",
          "ok",
          "No comparable position telemetry yet.",
          "chart telemetry"
        )
      );
    } else {
      const bad = comparable.filter(([id, shown]) => {
        const actual = input.positions!.balances[id];
        const tolerance = Math.max(
          Math.abs(actual) * BALANCE_TOLERANCE_REL,
          BALANCE_TOLERANCE_SOL
        );
        return !finite(actual) || Math.abs(shown - actual) > tolerance;
      });
      checks.push(
        bad.length > 0
          ? check(
              "position-match",
              "Staking chart vs feed",
              "warning",
              `Chart balances differ from the fresh read: ${bad.map(([id]) => id).join(", ")}.`,
              "chart telemetry",
              "mismatch"
            )
          : check(
              "position-match",
              "Staking chart vs feed",
              "ok",
              `Chart matches live balances for ${comparable.map(([id]) => id).join(", ")}.`,
              "chart telemetry"
            )
      );
    }
  } else {
    checks.push(
      check(
        "position-match",
        "Staking chart vs feed",
        "ok",
        input.positions
          ? "Growth chart has not reported telemetry yet."
          : "No wallet connected — position cross-check skipped.",
        "wallet"
      )
    );
  }

  // 5. Position feed provenance (informational unless it says "demo").
  if (!input.positions) {
    checks.push(
      check(
        "position-feed",
        "Staking balances",
        "ok",
        "No wallet connected — nothing to audit here.",
        "wallet"
      )
    );
  } else if (isDemo(input.positions.source)) {
    checks.push(
      check(
        "position-feed",
        "Staking balances",
        "critical",
        "Position feed reported demo data.",
        input.positions.source,
        "simulated"
      )
    );
  } else if (!isFresh(input.positions.fetchedAt, AUDIT_FRESHNESS_MS, now)) {
    checks.push(
      check(
        "position-feed",
        "Staking balances",
        "warning",
        "Position read is older than the freshness window.",
        input.positions.source,
        "stale"
      )
    );
  } else {
    checks.push(
      check(
        "position-feed",
        "Staking balances",
        "ok",
        "Live on-chain balances read for the connected wallet.",
        input.positions.source
      )
    );
  }

  // 6. Refresh cadence — the 3-second promise. Staking telemetry only counts
  //    when a wallet is connected; otherwise nothing on the page is polling
  //    that feed, so a stale timestamp is not a broken chart.
  const refreshed = [
    candleTelemetry?.updatedAt,
    input.positions ? stakeTelemetry?.updatedAt : null,
  ].filter((t): t is number => finite(t));
  if (refreshed.length === 0) {
    checks.push(
      check(
        "refresh-cadence",
        "3s refresh",
        "ok",
        "No mounted chart reporting yet.",
        "chart telemetry"
      )
    );
  } else {
    const newest = Math.max(...refreshed);
    checks.push(
      isFresh(newest, AUDIT_TELEMETRY_MS, now)
        ? check(
            "refresh-cadence",
            "3s refresh",
            "ok",
            "Mounted charts refreshed within the last few seconds.",
            "chart telemetry"
          )
        : check(
            "refresh-cadence",
            "3s refresh",
            "warning",
            "A mounted chart has stopped refreshing.",
            "chart telemetry",
            "stale"
          )
    );
  }

  const alerts: AuditAlert[] = checks
    .filter((c): c is AuditCheck & { kind: AuditKind; severity: Exclude<AuditSeverity, "ok"> } =>
      c.severity !== "ok" && Boolean(c.kind)
    )
    .map((c) => ({
      id: c.id,
      kind: c.kind,
      severity: c.severity,
      title: ALERT_TITLES[c.kind],
      message: c.detail,
    }));

  const verdict: AuditVerdict = checks.some((c) => c.severity === "critical")
    ? "critical"
    : checks.some((c) => c.severity === "warning")
      ? "degraded"
      : "live";

  return {
    verdict,
    checks,
    alerts,
    checkedAt: now,
    demoMode: input.demoMode,
    sources: {
      market: input.market?.source ?? "none",
      candles: input.candles?.source ?? "none",
      positions: input.positions?.source ?? (input.positions ? "live" : "none"),
    },
  };
}

const ALERT_TITLES: Record<AuditKind, string> = {
  simulated: "Simulated chart data detected",
  "no-live-data": "Chart has no live data",
  stale: "Chart data went stale",
  mismatch: "Chart differs from live feed",
};

/** Keys uniquely identify an active alert so transitions can be diffed. */
export function alertKey(alert: AuditAlert): string {
  return `${alert.id}:${alert.kind}`;
}
