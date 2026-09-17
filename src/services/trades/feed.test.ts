import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import {
  fetchRecentTrades,
  invalidateTradesCache,
} from "@/services/trades/feed";

const EMPTY = JSON.stringify({ jsonrpc: "2.0", id: 1, result: null });

function rpcResponse() {
  return {
    ok: true,
    status: 200,
    json: async () => JSON.parse(EMPTY),
  } as unknown as Response;
}

describe("fetchRecentTrades snapshot cache", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    invalidateTradesCache();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    invalidateTradesCache();
  });

  it("reuses the snapshot within TTL (no second scan)", async () => {
    let fetchCalls = 0;
    vi.spyOn(globalThis, "fetch").mockImplementation(async () => {
      fetchCalls++;
      return rpcResponse();
    });

    const first = await fetchRecentTrades();
    expect(first.status).toBe("ready");

    const callsAfterFirst = fetchCalls;

    const second = await fetchRecentTrades();
    expect(second.status).toBe("ready");
    expect(fetchCalls).toBe(callsAfterFirst);
    expect(second).toBe(first);
  });

  it("forceRefresh triggers a new scan", async () => {
    let fetchCalls = 0;
    vi.spyOn(globalThis, "fetch").mockImplementation(async () => {
      fetchCalls++;
      return rpcResponse();
    });

    await fetchRecentTrades();
    const callsAfterFirst = fetchCalls;

    await fetchRecentTrades({ forceRefresh: true });

    expect(fetchCalls).toBeGreaterThan(callsAfterFirst);
  });

  it("invalidateTradesCache busts the cached snapshot", async () => {
    let fetchCalls = 0;
    vi.spyOn(globalThis, "fetch").mockImplementation(async () => {
      fetchCalls++;
      return rpcResponse();
    });

    await fetchRecentTrades();
    const callsAfterFirst = fetchCalls;

    invalidateTradesCache();
    await fetchRecentTrades();

    expect(fetchCalls).toBeGreaterThan(callsAfterFirst);
  });
});