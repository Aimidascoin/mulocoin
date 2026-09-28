import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import {
  fetchRecentTrades,
  invalidateTradesCache,
} from "@/services/trades/feed";

const EMPTY = JSON.stringify({ jsonrpc: "2.0", id: 1, result: null });
const CURVE = "BPbS4oFJEBP4kT3JrZWbQyJu3EgfQ7TpcRFsm4PsruuW";
const TRADER = "CjuMwbNp1fR2MKLiSFA1PqJJfYN6My3BkDHaj8zQLQKn";
const PUMP = "6EF8rrecthR5Dkzon8Nwu78hRvfCKubJ14M5uBEwF6P";
const MINT = "CrW8SUAiL7hvCTkKL4esWyTE5XiqANZZo5sW3GXQpump";

function rpcResponse() {
  return {
    ok: true,
    status: 200,
    json: async () => JSON.parse(EMPTY),
  } as unknown as Response;
}

function rpcResult(body: unknown) {
  return {
    ok: true,
    status: 200,
    json: async () => ({ jsonrpc: "2.0", id: 1, result: body }),
  } as unknown as Response;
}

function rawTx(overrides: Record<string, unknown> = {}) {
  return {
    blockTime: 1_790_081_360,
    meta: {
      err: null,
      preBalances: [0, 3_000_000_000],
      postBalances: [0, 3_002_399_140],
      preTokenBalances: [
        {
          accountIndex: 0,
          mint: MINT,
          owner: TRADER,
          uiTokenAmount: { amount: "0", decimals: 6 },
        },
        {
          accountIndex: 2,
          mint: MINT,
          owner: CURVE,
          uiTokenAmount: { amount: "100000000000000", decimals: 6 },
        },
      ],
      postTokenBalances: [
        {
          accountIndex: 0,
          mint: MINT,
          owner: TRADER,
          uiTokenAmount: { amount: "80596383452", decimals: 6 },
        },
        {
          accountIndex: 2,
          mint: MINT,
          owner: CURVE,
          uiTokenAmount: { amount: "99919403616548", decimals: 6 },
        },
      ],
      logMessages: [
        `Program ${PUMP} invoke [1]`,
        "Program log: Instruction: BuyExactQuoteInV2",
      ],
    },
    transaction: {
      message: {
        accountKeys: [TRADER, CURVE, "3b5rL...", "pump0..."],
      },
    },
    ...overrides,
  };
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

describe("fetchRecentTrades pricing (curve, not trader delta)", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    invalidateTradesCache();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    invalidateTradesCache();
  });

  it("prices a raw RPC buy from the curve amount, with trader attribution", async () => {
    let call = 0;
    vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
      call++;
      const body = JSON.parse(String(init?.body));
      const method = body?.method;
      if (method === "getSignaturesForAddress") {
        return rpcResult([
          { signature: "sig-curve-buy", blockTime: 1_790_081_360 },
        ]);
      }
      if (method === "getTransaction") {
        return rpcResult(rawTx());
      }
      return rpcResult(null);
    });

    const result = await fetchRecentTrades({ forceRefresh: true });

    expect(result.status).toBe("ready");
    expect(result.trades).toHaveLength(1);
    const trade = result.trades[0];
    expect(trade.side).toBe("buy");
    expect(trade.amountSol).toBeCloseTo(0.00239914, 8);
    expect(trade.amountMulo).toBeCloseTo(80596.383452, 5);
    expect(trade.wallet).toBe(TRADER);
    expect(trade.signature).toBe("sig-curve-buy");
    expect(call).toBeGreaterThan(0);
  });
});