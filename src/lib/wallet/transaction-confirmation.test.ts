import { describe, expect, it, vi } from "vitest";
import type { Connection } from "@solana/web3.js";
import { confirmSentTransaction } from "@/lib/wallet/transaction-confirmation";

function fakeConnection(overrides: {
  confirm?: (...args: unknown[]) => Promise<unknown>;
  status?: (...args: unknown[]) => Promise<unknown>;
}): Connection {
  return {
    confirmTransaction: vi.fn(overrides.confirm ?? (async () => ({ value: { err: null } }))),
    getSignatureStatus: vi.fn(overrides.status ?? (async () => ({ value: null }))),
  } as unknown as Connection;
}

describe("confirmSentTransaction", () => {
  it("accepts a normal confirmed result", async () => {
    const connection = fakeConnection({});
    await expect(confirmSentTransaction(connection, "sig")).resolves.toEqual({
      confirmed: true,
      err: null,
    });
  });

  it("still confirms when confirmation times out but the chain has the signature", async () => {
    const connection = fakeConnection({
      confirm: async () => {
        throw new Error("Transaction confirmation timeout");
      },
      status: async () => ({
        value: { confirmationStatus: "finalized", err: null, slot: 1 },
      }),
    });
    await expect(confirmSentTransaction(connection, "sig")).resolves.toEqual({
      confirmed: true,
      err: null,
    });
  });

  it("reports a real on-chain program error", async () => {
    const connection = fakeConnection({
      confirm: async () => ({ value: { err: { InstructionError: [0, "custom"] } } }),
    });
    const result = await confirmSentTransaction(connection, "sig");
    expect(result.confirmed).toBe(true);
    expect(result.err).toContain("InstructionError");
  });

  it("does not claim failure when both RPC calls are unavailable", async () => {
    const connection = fakeConnection({
      confirm: async () => {
        throw new Error("429");
      },
      status: async () => {
        throw new Error("429");
      },
    });
    await expect(confirmSentTransaction(connection, "sig")).resolves.toEqual({
      confirmed: false,
      err: null,
    });
  });
});
