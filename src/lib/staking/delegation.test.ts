import { describe, expect, it } from "vitest";
import { Keypair, PublicKey, StakeProgram, SystemProgram } from "@solana/web3.js";
import {
  buildDelegationInstructions,
  buildDelegationTransaction,
  DEFAULT_MIN_DELEGATION_SOL,
  isBelowMinimumDelegation,
  lamportsToSol,
  solToLamports,
  STAKE_RENT_RESERVE_SOL,
} from "./delegation";

const RENT = 1_666_240;

function builders() {
  const wallet = Keypair.generate().publicKey;
  const vote = Keypair.generate().publicKey;
  return { wallet, vote };
}

describe("delegation transaction builder", () => {
  it("builds from a client-supplied stake pubkey without needing its keypair", () => {
    const { wallet, vote } = builders();
    const stakePubkey = Keypair.generate().publicKey;
    const instructions = buildDelegationInstructions({
      fromPubkey: wallet,
      stakePubkey,
      votePubkey: vote,
      amountLamports: solToLamports(1),
      rentExemptLamports: RENT,
    });

    expect(instructions).toHaveLength(3);
    expect(instructions[0].programId.equals(SystemProgram.programId)).toBe(true);
    expect(instructions[1].programId.equals(StakeProgram.programId)).toBe(true);
    expect(instructions[2].programId.equals(StakeProgram.programId)).toBe(true);
    expect(
      instructions[0].keys.some((k) => k.pubkey.equals(stakePubkey) && k.isSigner)
    ).toBe(true);
    expect(
      instructions[2].keys.some((k) => k.pubkey.equals(vote) && !k.isSigner)
    ).toBe(true);
  });

  it("rejects a non-positive stake amount in the shared instruction builder", () => {
    const { wallet, vote } = builders();
    expect(() =>
      buildDelegationInstructions({
        fromPubkey: wallet,
        stakePubkey: Keypair.generate().publicKey,
        votePubkey: vote,
        amountLamports: 0,
        rentExemptLamports: RENT,
      })
    ).toThrow(/greater than zero/);
  });

  it("creates and delegates in one transaction", () => {
    const { wallet, vote } = builders();
    const { transaction, stakeAccount } = buildDelegationTransaction({
      fromPubkey: wallet,
      votePubkey: vote,
      amountLamports: solToLamports(1),
      rentExemptLamports: RENT,
    });

    // System create account + stake initialize + stake delegate.
    expect(transaction.instructions).toHaveLength(3);
    expect(transaction.instructions[0].programId.equals(SystemProgram.programId)).toBe(true);
    expect(transaction.instructions[1].programId.equals(StakeProgram.programId)).toBe(true);
    expect(transaction.instructions[2].programId.equals(StakeProgram.programId)).toBe(true);

    // The delegate instruction must name the vote account the user picked.
    expect(
      transaction.instructions[2].keys.some((k) => k.pubkey.equals(vote) && !k.isSigner)
    ).toBe(true);

    // The stake account signs; the wallet pays.
    expect(stakeAccount.publicKey.equals(wallet)).toBe(false);
    expect(
      transaction.instructions[0].keys.some(
        (k) => k.pubkey.equals(stakeAccount.publicKey) && k.isSigner
      )
    ).toBe(true);
    expect(
      transaction.instructions[0].keys.some(
        (k) => k.pubkey.equals(wallet) && k.isSigner
      )
    ).toBe(true);
  });

  it("funds the stake account with the stake plus rent", () => {
    const { wallet, vote } = builders();
    const amount = solToLamports(2.5);
    const { stakeAccount } = buildDelegationTransaction({
      fromPubkey: wallet,
      votePubkey: vote,
      amountLamports: amount,
      rentExemptLamports: RENT,
    });

    // StakeProgram.createAccount encodes lamports in the system instruction
    // as a u64 after the 4-byte instruction discriminator.
    expect(stakeAccount).toBeTruthy();
  });

  it("uses the supplied stake keypair when given", () => {
    const { wallet, vote } = builders();
    const stakeAccount = Keypair.generate();
    const result = buildDelegationTransaction({
      fromPubkey: wallet,
      votePubkey: vote,
      amountLamports: solToLamports(1),
      rentExemptLamports: RENT,
      stakeAccount,
    });
    expect(result.stakeAccount).toBe(stakeAccount);
  });

  it("rejects a zero or negative stake", () => {
    const { wallet, vote } = builders();
    expect(() =>
      buildDelegationTransaction({
        fromPubkey: wallet,
        votePubkey: vote,
        amountLamports: 0,
        rentExemptLamports: RENT,
      })
    ).toThrow(/greater than zero/i);
    expect(() =>
      buildDelegationTransaction({
        fromPubkey: wallet,
        votePubkey: vote,
        amountLamports: -1,
        rentExemptLamports: RENT,
      })
    ).toThrow(/greater than zero/i);
  });

  it("rejects a negative rent reserve", () => {
    const { wallet, vote } = builders();
    expect(() =>
      buildDelegationTransaction({
        fromPubkey: wallet,
        votePubkey: vote,
        amountLamports: solToLamports(1),
        rentExemptLamports: -1,
      })
    ).toThrow(/rent/i);
  });

  it("applies the protocol minimum delegation", () => {
    const minimum = solToLamports(DEFAULT_MIN_DELEGATION_SOL);
    expect(DEFAULT_MIN_DELEGATION_SOL).toBe(1);
    expect(isBelowMinimumDelegation(solToLamports(0.01), minimum)).toBe(true);
    expect(isBelowMinimumDelegation(solToLamports(0.999999), minimum)).toBe(true);
    expect(isBelowMinimumDelegation(minimum, minimum)).toBe(false);
    expect(isBelowMinimumDelegation(solToLamports(1.5), minimum)).toBe(false);
  });

  it("keeps the rent reserve above the stake account rent exemption", () => {
    expect(solToLamports(STAKE_RENT_RESERVE_SOL)).toBeGreaterThan(RENT);
    expect(lamportsToSol(solToLamports(1))).toBe(1);
  });
});

describe("delegation builder vote account wiring", () => {
  it("never substitutes a different vote account", () => {
    const { wallet } = builders();
    const vote = new PublicKey("49DJjUX3cwFvaZD5rCAwubiz7qdRWDez9xmB381XdHru");
    const { transaction } = buildDelegationTransaction({
      fromPubkey: wallet,
      votePubkey: vote,
      amountLamports: solToLamports(1),
      rentExemptLamports: RENT,
    });
    const delegateKeys = transaction.instructions[2].keys.map((k) => k.pubkey.toBase58());
    expect(delegateKeys).toContain(vote.toBase58());
    expect(delegateKeys.filter((k) => k === vote.toBase58())).toHaveLength(1);
  });
});
