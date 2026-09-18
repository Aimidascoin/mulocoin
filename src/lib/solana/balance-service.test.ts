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
    const fetchMock = stubBrowserFetch({ status: "ready", priceUsd: 0.00123 });
    const result = await fetchVerifiedPrices();
    expect(fetchMock).toHaveBeenCalledWith("/api/market", { cache: "no-store" });
    expect(result.muloUsd).toBe(0.00123);
    expect(result.solUsd).toBe(
      Number(process.env.NEXT_PUBLIC_SOL_USD_REFERENCE) > 0
        ? Number(process.env.NEXT_PUBLIC_SOL_USD_REFERENCE)
        : null
    );
  });

  it("falls back to a null MULO price when the market feed is not ready", async () => {
    withWindow();
    stubBrowserFetch({ status: "loading", priceUsd: null });
    const result = await fetchVerifiedPrices();
    expect(result.muloUsd).toBeNull();
  });

  it("falls back to a null MULO price when the fetch fails", async () => {
    withWindow();
    stubBrowserFetch(null, { throws: true });
    const result = await fetchVerifiedPrices();
    expect(result.muloUsd).toBeNull();
  });
});