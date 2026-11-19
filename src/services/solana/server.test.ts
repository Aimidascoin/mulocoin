import { describe, it, expect, vi, afterEach } from "vitest";
import {
  getServerConnection,
  resilientFetch,
  rpcResultUnusable,
  resetPreferredRpcUrl,
} from "@/services/solana/server";

function rpcResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

const originalFetch = globalThis.fetch;

afterEach(() => {
  globalThis.fetch = originalFetch;
  resetPreferredRpcUrl();
  vi.restoreAllMocks();
});

describe("rpcResultUnusable", () => {
  it("flags an empty array result as unusable", async () => {
    const res = rpcResponse({ jsonrpc: "2.0", id: 1, result: [] });
    await expect(rpcResultUnusable(res)).resolves.toBe(true);
  });

  it("flags a null result as unusable", async () => {
    const res = rpcResponse({ jsonrpc: "2.0", id: 1, result: null });
    await expect(rpcResultUnusable(res)).resolves.toBe(true);
  });

  it("flags a missing result as unusable", async () => {
    const res = rpcResponse({ jsonrpc: "2.0", id: 1 });
    await expect(rpcResultUnusable(res)).resolves.toBe(true);
  });

  it("flags a jsonrpc error as unusable", async () => {
    const res = rpcResponse({
      jsonrpc: "2.0",
      id: 1,
      error: { code: -32602, message: "Invalid param" },
    });
    await expect(rpcResultUnusable(res)).resolves.toBe(true);
  });

  it("accepts a populated result", async () => {
    const res = rpcResponse({
      jsonrpc: "2.0",
      id: 1,
      result: [{ signature: "abc" }],
    });
    await expect(rpcResultUnusable(res)).resolves.toBe(false);
  });

  it("accepts a populated object result", async () => {
    const res = rpcResponse({
      jsonrpc: "2.0",
      id: 1,
      result: { value: { lamports: 1 } },
    });
    await expect(rpcResultUnusable(res)).resolves.toBe(false);
  });

  it("does not consume the body so the caller can still read it", async () => {
    const res = rpcResponse({ jsonrpc: "2.0", id: 1, result: [] });
    await rpcResultUnusable(res);
    await expect(res.json()).resolves.toEqual({
      jsonrpc: "2.0",
      id: 1,
      result: [],
    });
  });
});

describe("resilientFetch", () => {
  it("skips an endpoint that answers 200 with an empty payload", async () => {
    // publicnode answers 200 + result:[] for accounts that have history.
    globalThis.fetch = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(typeof input === "string" ? input : input.toString());
      if (url.includes("first")) {
        return rpcResponse({ jsonrpc: "2.0", id: 1, result: [] });
      }
      return rpcResponse({ jsonrpc: "2.0", id: 1, result: [{ signature: "ok" }] });
    }) as unknown as typeof fetch;

    const res = await resilientFetch("https://first.example", { method: "POST" });
    const body = await res.json();

    expect(body.result).toEqual([{ signature: "ok" }]);
    expect(globalThis.fetch).toHaveBeenCalled();
  });

  it("returns the last response when every endpoint looks empty", async () => {
    globalThis.fetch = vi.fn(async () =>
      rpcResponse({ jsonrpc: "2.0", id: 1, result: [] })
    ) as unknown as typeof fetch;

    const res = await resilientFetch("https://first.example", { method: "POST" });
    const body = await res.json();

    expect(body).toEqual({ jsonrpc: "2.0", id: 1, result: [] });
  });

  it("tries the next endpoint on a non-2xx response", async () => {
    globalThis.fetch = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(typeof input === "string" ? input : input.toString());
      if (url.includes("first")) return rpcResponse({}, 429);
      return rpcResponse({ jsonrpc: "2.0", id: 1, result: [{ signature: "ok" }] });
    }) as unknown as typeof fetch;

    const res = await resilientFetch("https://first.example", { method: "POST" });
    await expect(res.json()).resolves.toEqual({
      jsonrpc: "2.0",
      id: 1,
      result: [{ signature: "ok" }],
    });
  });

  it("keeps the fullest signature list instead of a truncated first response", async () => {
    // publicnode returns 1 of 25 signatures; another endpoint returns the full
    // page. A non-empty-but-short result must not hide the real history.
    let call = 0;
    globalThis.fetch = vi.fn(async () => {
      call++;
      const result =
        call === 1
          ? [{ signature: "only-one" }]
          : Array.from({ length: 25 }, (_, i) => ({ signature: `sig-${i}` }));
      return rpcResponse({ jsonrpc: "2.0", id: 1, result });
    }) as unknown as typeof fetch;

    const init = {
      method: "POST",
      body: JSON.stringify({
        jsonrpc: "2.0",
        id: 1,
        method: "getSignaturesForAddress",
        params: ["wallet", { limit: 25 }],
      }),
    } as RequestInit;
    const res = await resilientFetch("https://first.example", init);
    const body = await res.json();

    expect(body.result).toHaveLength(25);
    expect(globalThis.fetch).toHaveBeenCalledTimes(2);
  });
});

describe("getServerConnection", () => {
  it("does not stack web3.js 429 retries on top of endpoint rotation", async () => {
    const retryLog = vi.spyOn(console, "error").mockImplementation(() => {});
    let calls = 0;
    globalThis.fetch = vi.fn(async () => {
      calls++;
      return rpcResponse({}, 429);
    }) as unknown as typeof fetch;

    const connection = getServerConnection();
    await expect(connection.getGenesisHash()).rejects.toThrow(/429/);

    // resilientFetch rotates endpoints; web3.js's built-in 5x exponential
    // backoff would additionally log "Retrying after ..." and multiply the
    // latency by ~7.5s per RPC call.
    expect(calls).toBeGreaterThan(0);
    expect(
      retryLog.mock.calls.some(([message]) =>
        String(message).includes("Retrying after")
      )
    ).toBe(false);
  });
});
