import { describe, expect, it } from "vitest";
import { Keypair } from "@solana/web3.js";
import { validateDelegateRequest } from "./delegate-request";

const wallet = Keypair.generate().publicKey.toBase58();
const vote = Keypair.generate().publicKey.toBase58();
const stake = Keypair.generate().publicKey.toBase58();

function validBody() {
  return {
    votePubkey: vote,
    wallet,
    stakeAccountPubkey: stake,
    amountSol: 1.5,
    network: "mainnet-beta",
  };
}

describe("validateDelegateRequest", () => {
  it("accepts a well-formed mainnet request", () => {
    const result = validateDelegateRequest(validBody());
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value.votePubkey).toBe(vote);
    expect(result.value.wallet).toBe(wallet);
    expect(result.value.amountLamports).toBe(1_500_000_000);
  });

  it("allows a missing network but defaults to mainnet semantics", () => {
    const body = validBody();
    delete (body as Record<string, unknown>).network;
    expect(validateDelegateRequest(body).ok).toBe(true);
  });

  it("rejects devnet", () => {
    expect(validateDelegateRequest({ ...validBody(), network: "devnet" })).toEqual({
      ok: false,
      error: "Native delegation is only available on mainnet-beta.",
    });
  });

  it("rejects invalid addresses", () => {
    expect(
      validateDelegateRequest({ ...validBody(), votePubkey: "not-a-key" })
    ).toEqual({ ok: false, error: "votePubkey is not a valid Solana address." });
    expect(
      validateDelegateRequest({ ...validBody(), wallet: 42 })
    ).toEqual({ ok: false, error: "wallet is not a valid Solana address." });
  });

  it("rejects a reused stake account", () => {
    expect(
      validateDelegateRequest({ ...validBody(), stakeAccountPubkey: wallet })
    ).toEqual({
      ok: false,
      error: "The stake account must be a new, distinct account.",
    });
    expect(
      validateDelegateRequest({ ...validBody(), stakeAccountPubkey: vote })
    ).toEqual({
      ok: false,
      error: "The stake account must be a new, distinct account.",
    });
  });

  it.each([0, -1, NaN, Infinity, "abc", 100_001])(
    "rejects the invalid amount %s",
    (amountSol) => {
      const result = validateDelegateRequest({ ...validBody(), amountSol });
      expect(result.ok).toBe(false);
    }
  );

  it("rejects non-object input", () => {
    expect(validateDelegateRequest(null)).toEqual({
      ok: false,
      error: "Invalid JSON body.",
    });
  });
});
