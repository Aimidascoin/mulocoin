import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { pollSignatureConfirmation } from "@/lib/trading/confirmation";

const SIG = "5wFKR2vHBqBb4G9P5X2K6n1xVo9rPv4gUqKj7z6pXr8sA3hGwC2bNmDfTiJqYz8vU1eR";

function rpcResponse(confirmationStatus?: string, err?: unknown) {
  return {
    json: async () => ({
      result: {
        value: [
          {
            err: err ?? null,
            slot: 123456,
            confirmationStatus: confirmationStatus ?? null,
          },
        ],
      },
    }),
  };
}

function errorResponse() {
  return {
    json: async () => {
      throw new Error("bad body");
    },
  };
}

function mockFetchFor(urlToBody: (url: string) => ReturnType<typeof rpcResponse> | ReturnType<typeof errorResponse>): void {
  vi.spyOn(globalThis, "fetch").mockImplementation(
    async (input: RequestInfo | URL) =>
      urlToBody(String(input)) as unknown as Response
  );
}

describe("pollSignatureConfirmation", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("returns confirmed when any RPC says finalized", async () => {
    mockFetchFor(() => rpcResponse("finalized"));

    const result = await pollSignatureConfirmation(SIG, {
      maxPolls: 1,
      pollMs: 0,
      rpcUrls: ["https://a.sol"],
    });

    expect(result.confirmed).toBe(true);
    expect(result.slot).toBe(123456);
    expect(result.err).toBeNull();
  });

  it("accepts 'confirmed' status (not just finalized)", async () => {
    mockFetchFor(() => rpcResponse("confirmed"));

    const result = await pollSignatureConfirmation(SIG, {
      maxPolls: 1,
      pollMs: 0,
      rpcUrls: ["https://a.sol"],
    });

    expect(result.confirmed).toBe(true);
  });

  it("returns confirmed with error when RPC reports instruction error", async () => {
    mockFetchFor(() => rpcResponse(undefined, [0, "Custom Error code 6002"]));

    const result = await pollSignatureConfirmation(SIG, {
      maxPolls: 1,
      pollMs: 0,
      rpcUrls: ["https://a.sol"],
    });

    expect(result.confirmed).toBe(true);
    expect(result.err).toContain("6002");
    expect(result.err).toContain("slippage");
  });

  it("finds confirmation from the fastest RPC endpoint", async () => {
    mockFetchFor((url) =>
      url === "https://a.sol" ? errorResponse() : rpcResponse("finalized")
    );

    const result = await pollSignatureConfirmation(SIG, {
      maxPolls: 1,
      pollMs: 0,
      rpcUrls: ["https://a.sol", "https://b.sol"],
    });

    expect(result.confirmed).toBe(true);
    expect(result.slot).toBe(123456);
  });

  it("returns unconfirmed after max polls exhausted", async () => {
    mockFetchFor(() =>
      rpcResponse(null as unknown as undefined)
    );

    let calls = 0;
    vi.restoreAllMocks();
    vi.spyOn(globalThis, "fetch").mockImplementation(async () => {
      calls++;
      return { json: async () => ({ result: { value: null } }) } as unknown as Response;
    });

    const result = await pollSignatureConfirmation(SIG, {
      maxPolls: 2,
      pollMs: 0,
      rpcUrls: ["https://a.sol"],
    });

    expect(result.confirmed).toBe(false);
    expect(calls).toBe(2);
  });

  it("keeps polling past one dead RPC if a sibling responds", async () => {
    mockFetchFor((url) => (url === "https://a.sol" ? rpcResponse(null as unknown as undefined) : rpcResponse("finalized")));

    const result = await pollSignatureConfirmation(SIG, {
      maxPolls: 1,
      pollMs: 0,
      rpcUrls: ["https://a.sol", "https://b.sol"],
    });

    expect(result.confirmed).toBe(true);
  });

  it("returns unconfirmed if all RPCs error", async () => {
    mockFetchFor(() => errorResponse());

    const result = await pollSignatureConfirmation(SIG, {
      maxPolls: 3,
      pollMs: 0,
      rpcUrls: ["https://a.sol"],
    });

    expect(result.confirmed).toBe(false);
  });

  it("stops polling once the overall budget is exhausted", async () => {
    let calls = 0;
    vi.restoreAllMocks();
    vi.spyOn(globalThis, "fetch").mockImplementation(async () => {
      calls++;
      return {
        json: async () => ({ result: { value: null } }),
      } as unknown as Response;
    });

    const result = await pollSignatureConfirmation(SIG, {
      maxPolls: 5,
      pollMs: 0,
      rpcUrls: ["https://a.sol"],
      overallBudgetMs: 0,
    });

    expect(result.confirmed).toBe(false);
    expect(calls).toBe(0);
  });
});