import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import {
  executeTrade,
  executeTradeWithTimeout,
  refreshBlockhash,
  assembleSignedTx,
  createWalletSigner,
  createWalletSender,
  toErrorMessage,
} from "@/lib/trading/execute";
import type { WalletSigner, WalletSender } from "@/lib/trading/execute";
import type { TradeExecutionDeps } from "@/lib/trading/execute";
import {
  MessageV0,
  PublicKey,
  VersionedTransaction,
} from "@solana/web3.js";

const FAKE_SERIALIZED =
  "gQEAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=";

type FetchMock = (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>;
type SignMock = (tx: VersionedTransaction) => Promise<VersionedTransaction>;

function fakeSig() {
  const bytes = new Uint8Array(64);
  bytes[0] = 0x11;
  return bytes;
}

function fakeTx() {
  return {
    message: {
      version: 0,
      recentBlockhash: "11111111111111111111111111111111",
      header: { numRequiredSignatures: 1, numReadonlySignedAccounts: 0, numReadonlyUnsignedAccounts: 0 },
      serialize: () => new Uint8Array([1, 2, 3]),
    },
    serialize: () => new Uint8Array([1, 2, 3]),
    signatures: [fakeSig()],
  } as unknown as VersionedTransaction;
}

vi.mock("@solana/web3.js", async (importOriginal) => {
  const original: Record<string, unknown> = await importOriginal();
  const VersionedTransaction = original.VersionedTransaction as new (
    ...args: unknown[]
  ) => object;
  return {
    ...original,
    VersionedTransaction: new Proxy(VersionedTransaction, {
      get: (target, prop) =>
        prop === "deserialize"
          ? vi.fn(() => fakeTx())
          : Reflect.get(target, prop),
    }),
    Connection: original.Connection,
    PublicKey: original.PublicKey,
  };
});

function jsonBody(body: unknown) {
  return new Response(JSON.stringify(body), { status: 200 });
}

function buildDeps(
  overrides?: Partial<{
    connection: TradeExecutionDeps["connection"];
    signTransaction?: SignMock;
    sendTransaction: TradeExecutionDeps["sendTransaction"];
    fetch: FetchMock;
    wallet: string;
  }>
): TradeExecutionDeps {
  return {
    connection: {
      confirmTransaction: vi.fn(async () => ({})),
      sendRawTransaction: vi.fn(async () => "raw-sig"),
    } as unknown as TradeExecutionDeps["connection"],
    signTransaction: undefined,
    sendTransaction: vi.fn(async () => "wallet-sig"),
    fetch: vi.fn(async () => jsonBody({ success: false })),
    wallet: "wallet111",
    ...overrides,
  } as TradeExecutionDeps;
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.spyOn(console, "error").mockImplementation(() => {});
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe("toErrorMessage", () => {
  it("extracts message from Error", () => {
    expect(toErrorMessage(new Error("boom"))).toBe("boom");
  });

  it("stringifies non-Error values", () => {
    expect(toErrorMessage("oops")).toBe("oops");
  });
});

describe("executeTrade", () => {
  it("falls back to wallet broadcast when signTransaction is absent", async () => {
    const fetch: FetchMock = async (input) => {
      const url = String(input);
      if (url.includes("/api/quote")) {
        return jsonBody({ success: true, data: { status: "ready" } });
      }
      if (url.includes("/api/trade/prepare")) {
        return jsonBody({
          success: true,
          data: { status: "ready", serializedTxBase64: FAKE_SERIALIZED },
        });
      }
      throw new Error(`unexpected ${url}`);
    };
    const deps = buildDeps({ fetch, signTransaction: undefined });
    const result = await executeTrade({
      side: "buy",
      amount: 1,
      slippage: 0.02,
      mint: "mint",
      deps,
    });
    expect(result.broadcast).toBe("client");
    expect(result.signature).toBe("wallet-sig");
  });

  it("signs then submits via server", async () => {
    const fetch: FetchMock = async (input) => {
      const url = String(input);
      if (url.includes("/api/quote")) {
        return jsonBody({ success: true, data: { status: "ready" } });
      }
      if (url.includes("/api/trade/prepare")) {
        return jsonBody({
          success: true,
          data: { status: "ready", serializedTxBase64: FAKE_SERIALIZED },
        });
      }
      if (url.includes("/api/trade/submit")) {
        return jsonBody({
          success: true,
          data: {
            status: "submitted",
            signature: "server-sig-123",
            broadcast: "server",
            confirmed: true,
            err: null,
          },
        });
      }
      throw new Error(`unexpected ${url}`);
    };
    const deps = buildDeps({
      fetch,
      signTransaction: vi.fn(async (tx: VersionedTransaction) => tx),
    });
    const result = await executeTrade({
      side: "sell",
      amount: 100,
      slippage: 0.05,
      mint: "mint",
      deps,
    });
    expect(result.signature).toBe("server-sig-123");
    expect(result.broadcast).toBe("server");
    expect(result.confirmed).toBe(true);
  });

  it("falls back to raw resend if server submit fails", async () => {
    const fetch: FetchMock = async (input) => {
      const url = String(input);
      if (url.includes("/api/quote")) {
        return jsonBody({ success: true, data: { status: "ready" } });
      }
      if (url.includes("/api/trade/prepare")) {
        return jsonBody({
          success: true,
          data: { status: "ready", serializedTxBase64: FAKE_SERIALIZED },
        });
      }
      if (url.includes("/api/trade/submit")) {
        return jsonBody({ success: false, error: "submit broke" });
      }
      throw new Error(`unexpected ${url}`);
    };
    const deps = buildDeps({
      fetch,
      signTransaction: vi.fn(async (tx: VersionedTransaction) => tx),
    });
    const result = await executeTrade({
      side: "buy",
      amount: 1,
      slippage: 0.02,
      mint: "mint",
      deps,
    });
    expect(result.broadcast).toBe("rpc-fallback");
  });

  it("falls back to wallet broadcast when signTransaction throws", async () => {
    const fetch: FetchMock = async (input) => {
      const url = String(input);
      if (url.includes("/api/quote")) {
        return jsonBody({ success: true, data: { status: "ready" } });
      }
      if (url.includes("/api/trade/prepare")) {
        return jsonBody({
          success: true,
          data: { status: "ready", serializedTxBase64: FAKE_SERIALIZED },
        });
      }
      throw new Error(`unexpected ${url}`);
    };
    const signTransaction: SignMock = async () => {
      throw new Error("wallet refused");
    };
    const deps = buildDeps({ fetch, signTransaction });
    const result = await executeTrade({
      side: "buy",
      amount: 1,
      slippage: 0.02,
      mint: "mint",
      deps,
    });
    expect(result.broadcast).toBe("client");
    expect(result.signature).toBe("wallet-sig");
  });
});

describe("executeTradeWithTimeout", () => {
  it("rejects when the wallet takes too long", async () => {
    const neverResolves = () => new Promise<never>(() => {});
    const deps = buildDeps({
      fetch: async (input) => {
        const url = String(input);
        if (url.includes("/api/quote")) {
          return jsonBody({ success: true, data: { status: "ready" } });
        }
        if (url.includes("/api/trade/prepare")) {
          return jsonBody({
            success: true,
            data: { status: "ready", serializedTxBase64: FAKE_SERIALIZED },
          });
        }
        throw new Error(`unexpected ${url}`);
      },
      signTransaction: neverResolves as unknown as SignMock,
    });
    const promise = executeTradeWithTimeout(
      { side: "buy", amount: 1, slippage: 0.02, mint: "mint", deps },
      100
    );
    vi.advanceTimersByTime(200);
    await expect(promise).rejects.toThrow("taking too long");
  });
});

function makeV0(blockhash: string) {
  const v0 = new MessageV0({
    header: {
      numRequiredSignatures: 1,
      numReadonlySignedAccounts: 0,
      numReadonlyUnsignedAccounts: 0,
    },
    staticAccountKeys: [new PublicKey(1), new PublicKey(2)],
    recentBlockhash: blockhash,
    compiledInstructions: [
      { programIdIndex: 1, accountKeyIndexes: [0], data: new Uint8Array() },
    ],
    addressTableLookups: [],
  });
  return new VersionedTransaction(v0, [new Uint8Array(64)]);
}

describe("refreshBlockhash", () => {
  it("swaps in a fresh blockhash and zeroes signatures", async () => {
    const tx = makeV0("11111111111111111111111111111111");
    const deps = {
      connection: {
        getLatestBlockhash: async () => ({
          blockhash: "22222222222222222222222222222222",
          lastValidBlockHeight: 999,
        }),
      },
    };
    const refreshed = await refreshBlockhash(
      deps as unknown as TradeExecutionDeps,
      tx
    );
    expect(refreshed).not.toBe(tx);
    expect(refreshed.message.recentBlockhash).toBe(
      "22222222222222222222222222222222"
    );
    expect([...refreshed.signatures[0]].every((b) => b === 0)).toBe(true);
    expect(refreshed.message.version).toBe(0);
  });

  it("returns the transaction unchanged when the blockhash is current", async () => {
    const tx = makeV0("11111111111111111111111111111111");
    const deps = {
      connection: {
        getLatestBlockhash: async () => ({
          blockhash: "11111111111111111111111111111111",
          lastValidBlockHeight: 1,
        }),
      },
    };
    expect(
      await refreshBlockhash(deps as unknown as TradeExecutionDeps, tx)
    ).toBe(tx);
  });
});

describe("assembleSignedTx", () => {
  it("layers the signature before the message bytes", () => {
    const tx = makeV0("11111111111111111111111111111111");
    const sig = new Uint8Array(64).fill(9);
    const bytes = assembleSignedTx(tx, [sig]);
    const messageLength = tx.message.serialize().length;
    expect(bytes[0]).toBe(1);
    expect([...bytes.subarray(1, 65)]).toEqual([...sig]);
    expect(bytes[65]).toBe(0x80);
    expect(bytes.length).toBe(1 + 64 + messageLength);
  });

  it("rejects zeroed signatures", () => {
    const tx = makeV0("11111111111111111111111111111111");
    expect(() => assembleSignedTx(tx, [new Uint8Array(64)])).toThrow(
      "without a signature"
    );
  });
});

describe("createWalletSigner", () => {
  it("returns the original signer for non-Solflare wallets", () => {
    const inner = vi.fn(async (tx: VersionedTransaction) => tx);
    expect(createWalletSigner(inner, "Phantom")).toBe(inner);
    expect(createWalletSigner(inner, undefined)).toBe(inner);
  });

  it("feeds Solflare serialized bytes and rebuilds a VersionedTransaction", async () => {
    const inner = vi.fn(async () => Uint8Array.from([9, 9, 9]));
    const wrapped = createWalletSigner(
      inner as unknown as WalletSigner,
      "Solflare"
    );
    const tx = fakeTx();
    const out = await wrapped(tx);
    expect(
      Array.from((inner.mock.calls[0] as unknown as [Uint8Array])[0])
    ).toEqual([1, 2, 3]);
    expect(out.message.version).toBe(0);
  });
});

describe("createWalletSender", () => {
  it("returns the original sender for non-Solflare wallets", () => {
    const inner = vi.fn(async () => "sig");
    expect(createWalletSender(inner as unknown as WalletSender, "Phantom")).toBe(
      inner
    );
  });

  it("rejects Solflare wallet broadcast instead of corrupting the transaction", async () => {
    const inner = vi.fn(async () => "sig");
    const wrapped = createWalletSender(inner as unknown as WalletSender, "Solflare");
    const tx = fakeTx();
    await expect(wrapped(tx, {} as never)).rejects.toThrow(/unsigned transaction/);
    expect(inner).not.toHaveBeenCalled();
  });
});

describe("executeTrade", () => {
  it("falls back to byte assembly when the wallet result cannot serialize", async () => {
    const fetch: FetchMock = async (input) => {
      const url = String(input);
      if (url.includes("/api/quote")) {
        return jsonBody({ success: true, data: { status: "ready" } });
      }
      if (url.includes("/api/trade/prepare")) {
        return jsonBody({
          success: true,
          data: { status: "ready", serializedTxBase64: FAKE_SERIALIZED },
        });
      }
      if (url.includes("/api/trade/submit")) {
        return jsonBody({
          success: true,
          data: {
            status: "submitted",
            signature: "server-sig",
            broadcast: "server",
            confirmed: false,
            err: null,
          },
        });
      }
      throw new Error(`unexpected ${url}`);
    };
    const signTransaction = (async () => ({
      message: {
        version: 0,
        header: { numRequiredSignatures: 1 },
        serialize: () => new Uint8Array([1, 2]),
      },
      serialize: () => {
        throw new Error("serialize exploded");
      },
      signatures: [fakeSig()],
    })) as unknown as SignMock;
    const deps = buildDeps({ fetch, signTransaction });
    const result = await executeTrade({
      side: "buy",
      amount: 1,
      slippage: 0.02,
      mint: "mint",
      deps,
    });
    expect(result.broadcast).toBe("server");
  });

  it("calls the injected fetch with the globalThis receiver (detached fetch fix)", async () => {
    const fetch: FetchMock = async () =>
      jsonBody({
        success: true,
        data: { status: "submitted", signature: "sig", broadcast: "server", confirmed: false, err: null },
      });
    const thisValues: unknown[] = [];
    const bound = fetch.bind(globalThis);
    const wrapped: FetchMock = async (input, init) => {
      const res = await bound(input, init);
      return res;
    };
    const probe: FetchMock = function (this: unknown, input, init) {
      thisValues.push(this);
      return wrapped(input, init);
    };
    const run = async () => {
      const deps = buildDeps({
        fetch: probe,
        signTransaction: (async () => ({
          message: { version: 0, header: { numRequiredSignatures: 1 }, serialize: () => new Uint8Array([1, 2]) },
          serialize: () => new Uint8Array([1, 2, 3]),
          signatures: [fakeSig()],
        })) as unknown as SignMock,
      });
      return executeTrade({ side: "buy", amount: 1, slippage: 0.02, mint: "mint", deps });
    };
    const promise = run();
    await promise.catch(() => {});
    expect(thisValues.length).toBeGreaterThan(0);
    expect(thisValues.every((value) => value === globalThis)).toBe(true);
  });
});