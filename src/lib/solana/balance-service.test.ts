import { afterEach, describe, expect, it, vi } from "vitest";
import { fetchVerifiedPrices } from "@/lib/solana/balance-service";

function stubBrowserFetch(body: unknown, opts: { ok?: boolean; throws?: boolean } = {}) {
  const fetchMock = vi.fn(async () => {
    if (opts.throws) throw new Error("network down");
    return {
      ok: opts.ok ?? true,
      json: async () => body,
    };
  });
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

function withWindow() {
  Object.defineProperty(globalThis, "window", {
    value: {},
    configurable: true,
    writable: true,
  });
}

describe("fetchVerifiedPrices", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    try {
      delete (globalThis as { window?: unknown }).window;
    } catch {
      // not present, nothing to restore
    }
  });

  it("returns a null MULO price outside a browser (no fetch is made)", async () => {
    const result = await fetchVerifiedPrices();
    expect(result.muloUsd).toBeNull();
  });

  it("returns the verified MULO price when /api/market is ready", async () => {
    withWindow();
    const fetchMock = stubBrowserFetch({
      success: true,
      data: {
        status: "ready",
        market: { priceUsd: 0.00123, priceSol: 0.000000789 },
      },
    });
    const result = await fetchVerifiedPrices();
    expect(fetchMock).toHaveBeenCalledWith("/api/market", { cache: "no-store" });
    expect(result.solUsd).toBe(0.00123 / 0.000000789);
    expect(result.muloUsd).toBe(0.00123);
  });

  it("derives SOL price from the MULO pair when no reference env is set", async () => {
    withWindow();
    stubBrowserFetch({
      success: true,
      data: { status: "ready", market: { priceUsd: 0.0025, priceSol: 0.000001 } },
    });
    const result = await fetchVerifiedPrices();
    expect(result.solUsd).toBe(2500);
    expect(result.muloUsd).toBe(0.0025);
  });

  it("falls back when the market feed is not ready", async () => {
    withWindow();
    stubBrowserFetch({
      success: true,
      data: { status: "loading", market: null },
    });
    const result = await fetchVerifiedPrices();
    expect(result.muloUsd).toBeNull();
  });

  it("falls back to a null MULO price when the fetch fails", async () => {
    withWindow();
    stubBrowserFetch(null, { throws: true });
    const result = await fetchVerifiedPrices();
    expect(result.solUsd).toBeNull();
    expect(result.muloUsd).toBeNull();
  });
});