import { describe, expect, it } from "vitest";
import {
  applyFunnelEvent,
  EMPTY_FUNNEL_DOC,
  normalizeFunnelPath,
  parseFunnelDoc,
  summarizeFunnel,
  validateFunnelEvent,
} from "./funnel";

const NOW = Date.UTC(2026, 10, 29, 12, 0, 0); // 2026-11-29

describe("validateFunnelEvent", () => {
  it("accepts allowlisted events and drops unknown fields (privacy)", () => {
    const out = validateFunnelEvent({
      event: "page_view",
      path: "/trade",
      address: "7GtSarEHjTJ6RC7L2bYfkNr5SXMBy98Kp7fr971apEPG",
      ip: "1.2.3.4",
      ref: "some-wallet",
    });
    expect(out).toEqual({ event: "page_view", path: "/trade", hasReferral: false });
  });

  it("rejects unknown events and unsafe paths", () => {
    expect(validateFunnelEvent({ event: "steal_keys" })).toBeNull();
    expect(validateFunnelEvent({ event: "page_view", path: "https://evil.example/x" })).toBeNull();
    expect(validateFunnelEvent(null)).toBeNull();
    expect(validateFunnelEvent("page_view")).toBeNull();
  });

  it("accepts trade warning telemetry events by name only", () => {
    for (const event of [
      "rewards_connect_open",
      "stake_connect_open",
      "trade_connect_open",
      "trade_large_curve_warning",
      "trade_stale_quote_preview",
      "trade_high_impact_preview",
    ] as const) {
      expect(validateFunnelEvent({ event, path: "/trade" })).toEqual({
        event,
        path: "/trade",
        hasReferral: false,
      });
    }
  });

  it("only accepts a boolean hasReferral flag, never the code itself", () => {
    expect(validateFunnelEvent({ event: "page_view", hasReferral: "abc" })?.hasReferral).toBe(false);
    expect(validateFunnelEvent({ event: "page_view", hasReferral: true })?.hasReferral).toBe(true);
  });
});

describe("normalizeFunnelPath", () => {
  it("strips query/hash and collapses slashes", () => {
    expect(normalizeFunnelPath("/staking?ref=abc#x")).toBe("/staking");
    expect(normalizeFunnelPath("//trade//")).toBe("/trade");
    expect(normalizeFunnelPath("/")).toBe("/");
  });

  it("rejects over-long or unsafe paths", () => {
    expect(normalizeFunnelPath(`/${"a".repeat(90)}`)).toBeNull();
    expect(normalizeFunnelPath("/trade phrase")).toBeNull();
    expect(normalizeFunnelPath(42)).toBeNull();
  });
});

describe("applyFunnelEvent + summarizeFunnel", () => {
  it("accumulates a 7-day summary with rates and previous-period change", () => {
    let doc = { ...EMPTY_FUNNEL_DOC, days: {} };
    // Previous window day (2026-11-21): 10 page views.
    const prev = Date.UTC(2026, 10, 21, 12);
    for (let i = 0; i < 10; i += 1) {
      doc = applyFunnelEvent(doc, { event: "page_view", path: "/" }, prev);
    }
    // Current window: 20 page views, 1 wallet connect, 1 stake confirmed.
    for (let i = 0; i < 20; i += 1) {
      doc = applyFunnelEvent(
        doc,
        { event: "page_view", path: i < 5 ? "/trade" : "/staking", hasReferral: i === 0 },
        NOW
      );
    }
    doc = applyFunnelEvent(doc, { event: "wallet_connect", path: "/staking" }, NOW);
    doc = applyFunnelEvent(doc, { event: "stake_confirmed", path: "/staking" }, NOW);

    const summary = summarizeFunnel(doc, NOW, 7);
    expect(summary.pageViews).toBe(20);
    expect(summary.totals.wallet_connect).toBe(1);
    expect(summary.rates.walletConnectPerPageView).toBe(0.05);
    expect(summary.previous.pageViewChangePct).toBe(100);
    expect(summary.hasReferral).toBe(1);
    expect(summary.topPages[0]).toEqual({ path: "/staking", views: 15 });
    expect(summary.daily).toHaveLength(7);
  });

  it("prunes days outside the retention window", () => {
    const old = Date.UTC(2025, 0, 1, 12);
    let doc = applyFunnelEvent({ ...EMPTY_FUNNEL_DOC, days: {} }, { event: "page_view", path: "/" }, old);
    doc = applyFunnelEvent(doc, { event: "page_view", path: "/" }, NOW);
    expect(Object.keys(doc.days)).toEqual(["2026-11-29"]);
  });

  it("returns null rates when there is no traffic", () => {
    const summary = summarizeFunnel({ ...EMPTY_FUNNEL_DOC, days: {} }, NOW, 30);
    expect(summary.pageViews).toBe(0);
    expect(summary.rates.walletConnectPerPageView).toBeNull();
    expect(summary.previous.pageViewChangePct).toBeNull();
  });
});

describe("parseFunnelDoc", () => {
  it("survives corrupt stored data", () => {
    expect(parseFunnelDoc("not json").days).toEqual({});
    expect(parseFunnelDoc(null).days).toEqual({});
  });
});
