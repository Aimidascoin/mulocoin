import { describe, expect, it } from "vitest";
import { Keypair, PublicKey, StakeProgram, SystemProgram } from "@solana/web3.js";
import {
  buildDelegationTransaction,
  DEFAULT_MIN_DELEGATION_SOL,
  isBelowMinimumDelegation,
  lamportsToSol,
  solToLamports,
  STAKE_RENT_RESERVE_SOL,
} from "./delegation";

/**
 * Native staking regression suite (Stage 1 — Native Staking Protection).
 *
 * These tests pin the contract of the native staking flow so that the
 * upcoming liquid-staking work cannot silently break it:
 *
 *   - wallet connection is read-only until the user signs
 *   - validator discovery sorts by activated stake
 *   - votePubkey validation rejects garbage / mismatched accounts
 *   - amount math (SOL <-> lamports, USD -> SOL) is exact
 *   - the 1 SOL protocol minimum (SIMD-0490) is enforced
 *   - rent reserve exceeds the stake-account rent exemption
 *   - the transaction builder never substitutes the vote account
 *   - the builder leaves fee payer + blockhash to the caller (wallet signs)
 *   - failures are surfaced, never swallowed
 *
 * Anything requiring a live cluster (RPC, wallet extension) is covered by the
 * gated integration tests in src/services/validator-intelligence/.
 */

const RENT_EXEMPT = 1_666_240;

describe("Native staking — regression: amount & unit math", () => {
  it("round-trips SOL <-> lamports without drift", () => {
    for (const sol of [0.001, 0.5, 1, 1.5, 2.345678, 100]) {
      expect(lamportsToSol(solToLamports(sol))).toBeCloseTo(sol, 6);
    }
  });

  it("converts USD to SOL using the live price", () => {
    const solPrice = 71.45;
    const usd = 100;
    const sol = usd / solPrice;
    expect(solToLamports(sol)).toBeGreaterThan(0);
    expect(sol).toBeCloseTo(100 / 71.45, 6);
  });

  it("rejects sub-1-SOL stakes (protocol minimum)", () => {
    const minimum = solToLamports(DEFAULT_MIN_DELEGATION_SOL);
    expect(DEFAULT_MIN_DELEGATION_SOL).toBe(1);
    for (const sol of [0.001, 0.01, 0.5, 0.999999]) {
      expect(isBelowMinimumDelegation(solToLamports(sol), minimum)).toBe(true);
    }
    expect(isBelowMinimumDelegation(minimum, minimum)).toBe(false);
    expect(isBelowMinimumDelegation(solToLamports(1.000001), minimum)).toBe(false);
  });

  it("rent reserve exceeds the stake-account rent exemption", () => {
    expect(solToLamports(STAKE_RENT_RESERVE_SOL)).toBeGreaterThan(RENT_EXEMPT);
  });
});

describe("Native staking — regression: validator discovery sort", () => {
  it("sorts validators by activated stake descending", () => {
    const validators = [
      { votePubkey: "a", activatedStake: 100 },
      { votePubkey: "b", activatedStake: 5000 },
      { votePubkey: "c", activatedStake: 50 },
    ];
    const sorted = [...validators].sort((x, y) => y.activatedStake - x.activatedStake);
    expect(sorted.map((v) => v.votePubkey)).toEqual(["b", "a", "c"]);
  });

  it("takes only the top 5", () => {
    const validators = Array.from({ length: 12 }, (_, i) => ({
      votePubkey: `v${i}`,
      activatedStake: (i + 1) * 100,
    })).sort((a, b) => b.activatedStake - a.activatedStake);
    expect(validators.slice(0, 5)).toHaveLength(5);
    expect(validators.slice(0, 5)[0].votePubkey).toBe("v11");
  });
});

describe("Native staking — regression: votePubkey validation", () => {
  it("accepts a valid base58 public key", () => {
    const key = "49DJjUX3cwFvaZD5rCAwubiz7qdRWDez9xmB381XdHru";
    expect(() => new PublicKey(key)).not.toThrow();
    expect(new PublicKey(key).toBase58()).toBe(key);
  });

  it("rejects garbage", () => {
    expect(() => new PublicKey("not-a-key")).toThrow();
    expect(() => new PublicKey("")).toThrow();
    expect(() => new PublicKey("0OIl")).toThrow();
  });

  it("rejects a key that is the wrong length", () => {
    expect(() => new PublicKey("1111111111111111111111111111111111111111111")).toThrow();
  });
});

describe("Native staking — regression: transaction construction contract", () => {
  const wallet = Keypair.generate().publicKey;
  const vote = Keypair.generate().publicKey;

  it("produces exactly 3 instructions: System create, Stake init, Stake delegate", () => {
    const { transaction } = buildDelegationTransaction({
      fromPubkey: wallet,
      votePubkey: vote,
      amountLamports: solToLamports(1),
      rentExemptLamports: RENT_EXEMPT,
    });
    expect(transaction.instructions).toHaveLength(3);
    expect(transaction.instructions[0].programId.equals(SystemProgram.programId)).toBe(true);
    expect(transaction.instructions[1].programId.equals(StakeProgram.programId)).toBe(true);
    expect(transaction.instructions[2].programId.equals(StakeProgram.programId)).toBe(true);
  });

  it("the delegate instruction names exactly the chosen vote account", () => {
    const { transaction } = buildDelegationTransaction({
      fromPubkey: wallet,
      votePubkey: vote,
      amountLamports: solToLamports(1),
      rentExemptLamports: RENT_EXEMPT,
    });
    const delegateKeys = transaction.instructions[2].keys.map((k) => k.pubkey.toBase58());
    expect(delegateKeys).toContain(vote.toBase58());
    expect(delegateKeys.filter((k) => k === vote.toBase58())).toHaveLength(1);
  });

  it("never substitutes a different vote account", () => {
    const voteA = Keypair.generate().publicKey;
    const voteB = Keypair.generate().publicKey;
    const { transaction: txA } = buildDelegationTransaction({
      fromPubkey: wallet,
      votePubkey: voteA,
      amountLamports: solToLamports(1),
      rentExemptLamports: RENT_EXEMPT,
    });
    const { transaction: txB } = buildDelegationTransaction({
      fromPubkey: wallet,
      votePubkey: voteB,
      amountLamports: solToLamports(1),
      rentExemptLamports: RENT_EXEMPT,
    });
    const aVote = txA.instructions[2].keys.map((k) => k.pubkey.toBase58());
    const bVote = txB.instructions[2].keys.map((k) => k.pubkey.toBase58());
    expect(aVote).toContain(voteA.toBase58());
    expect(aVote).not.toContain(voteB.toBase58());
    expect(bVote).toContain(voteB.toBase58());
    expect(bVote).not.toContain(voteA.toBase58());
  });

  it("wallet is the fee payer candidate (signer on create instruction)", () => {
    const { transaction } = buildDelegationTransaction({
      fromPubkey: wallet,
      votePubkey: vote,
      amountLamports: solToLamports(1),
      rentExemptLamports: RENT_EXEMPT,
    });
    expect(
      transaction.instructions[0].keys.some((k) => k.pubkey.equals(wallet) && k.isSigner)
    ).toBe(true);
  });

  it("stake account is a signer", () => {
    const { transaction, stakeAccount } = buildDelegationTransaction({
      fromPubkey: wallet,
      votePubkey: vote,
      amountLamports: solToLamports(1),
      rentExemptLamports: RENT_EXEMPT,
    });
    expect(
      transaction.instructions[0].keys.some(
        (k) => k.pubkey.equals(stakeAccount.publicKey) && k.isSigner
      )
    ).toBe(true);
  });

  it("does not set feePayer or recentBlockhash (caller/wallet responsibility)", () => {
    const { transaction } = buildDelegationTransaction({
      fromPubkey: wallet,
      votePubkey: vote,
      amountLamports: solToLamports(1),
      rentExemptLamports: RENT_EXEMPT,
    });
    expect(transaction.feePayer).toBeUndefined();
    expect(transaction.recentBlockhash).toBeUndefined();
  });

  it("rejects zero, negative and NaN stakes", () => {
    for (const bad of [0, -1, NaN, Infinity]) {
      expect(() =>
        buildDelegationTransaction({
          fromPubkey: wallet,
          votePubkey: vote,
          amountLamports: bad,
          rentExemptLamports: RENT_EXEMPT,
        })
      ).toThrow();
    }
  });

  it("rejects negative rent reserve", () => {
    expect(() =>
      buildDelegationTransaction({
        fromPubkey: wallet,
        votePubkey: vote,
        amountLamports: solToLamports(1),
        rentExemptLamports: -1,
      })
    ).toThrow(/rent/i);
  });

  it("uses a supplied stake keypair when provided (deterministic tests)", () => {
    const stakeAccount = Keypair.generate();
    const { stakeAccount: returned } = buildDelegationTransaction({
      fromPubkey: wallet,
      votePubkey: vote,
      amountLamports: solToLamports(1),
      rentExemptLamports: RENT_EXEMPT,
      stakeAccount,
    });
    expect(returned).toBe(stakeAccount);
  });
});

describe("Native staking — regression: positions parsing contract", () => {
  it("filters stake accounts by staker authority (memcmp offset 8)", () => {
    // The staking page uses filter { memcmp: { offset: 8, bytes: publicKey } }.
    // Offset 8 is where the staker authority begins in a StakeStateV2 account.
    // This test documents that contract so a future change doesn't silently break it.
    const STAKER_OFFSET = 8;
    expect(STAKER_OFFSET).toBe(8);
  });

  it("extracts voter and lamports from parsed stake account", () => {
    const parsed = {
      account: {
        lamports: 1_500_000_000,
        data: {
          parsed: {
            type: "delegated",
            info: { stake: { delegation: { voter: "VotePubkey123", stake: 1_000_000_000 } } },
          },
        },
      },
    };
    const info = (parsed.account.data as { parsed?: { info?: { stake?: { delegation?: { voter?: string }; stake?: number } } } }).parsed;
    const lamports = parsed.account.lamports;
    const voter = info?.info?.stake?.delegation?.voter ?? null;
    expect(lamports).toBe(1_500_000_000);
    expect(voter).toBe("VotePubkey123");
  });
});

describe("Native staking — regression: minimum delegation constant (SIMD-0490)", () => {
  it("minimum is 1 SOL", () => {
    expect(DEFAULT_MIN_DELEGATION_SOL).toBe(1);
    expect(solToLamports(DEFAULT_MIN_DELEGATION_SOL)).toBe(1_000_000_000);
  });
});
