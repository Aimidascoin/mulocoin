import { afterEach, describe, expect, it, vi } from "vitest";
import { PublicKey, type VersionedTransactionResponse } from "@solana/web3.js";
import bs58 from "bs58";
import { parseLiquidDepositTransaction } from "./deposit-history";
import { MULOCOIN } from "@/lib/mulocoin";
import {
  REFERRAL_MEMO_PREFIX,
  REFERRAL_MEMO_PROGRAM_ID,
} from "@/lib/liquid-staking/referral";

const WALLET = "CjuMwbNp1fR2MKLiSFA1PqJJfYN6My3BkDHaj8zQLQKn";
const MARINADE_PROGRAM = "MarBmsSgKXdrN1egZf5sqe1TMai9K1rChYNDJgjq7aD";
const MSOL_MINT = "mSoLzYCxHdYgdzU16g5QSh3i5K3z3KZK7ytfqcJm7So";
const JITO_PROGRAM = "SPoo1Ku8WFXoNDMHPsrGSTSG1Y47rzgn41SLUNakuHy";
const JITO_MINT = "J1toso1uCk3RLmjorhTtrVwY9HJ7X8V9yYac6Y7kGCPn";
const TOKEN_PROGRAM = "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA";
const ATA = "2WWLy7ei2gq8wyYVk9a32UenRyVHnzLAY65aKE1tVLw5";
const BUYBACK = "9xQeWvG816bUx9EPjHmaT23yvVM2ZWbrrpZb9PusVFin";
const REFERRER = "2iAaVEBXrnpVMNAH8JgSVfUaNr61kzDoMqhCUUDjqkZ2";

interface TxOptions {
  programId?: string;
  mint?: string;
  err?: unknown;
  /** Wallet lamports before the transaction. */
  walletPre?: number;
  walletPost?: number;
  /** Rent paid into the wallet's newly created ATA. */
  rent?: number;
  /** Provider tokens received, in base units. */
  tokenDelta?: bigint;
  fee?: number;
  blockTime?: number;
  slot?: number;
  /** Extra SOL accounts touched by the transaction (treasury / buyback). */
  feeWallets?: string[];
  /** Balance increases of the extra accounts, aligned with feeWallets. */
  feeWalletDeltas?: number[];
  /** A user referral paid from the same fee, named by a public memo. */
  referral?: { address: string; lamports: number };
}

function makeTx(opts: TxOptions = {}): VersionedTransactionResponse {
  const {
    programId = MARINADE_PROGRAM,
    mint = MSOL_MINT,
    err = null,
    walletPre = 100_085_642,
    walletPost = 8_592_202,
    rent = 1_488_440,
    tokenDelta = BigInt(63_429_815),
    fee = 5_000,
    blockTime = 1_764_357_527,
    slot = 471_059_926,
  } = opts;

  // account 0 = wallet, 1 = new ATA, 2 = mint, 3 = provider program
  const feeWallets = opts.feeWallets ?? [];
  const feeWalletDeltas = opts.feeWalletDeltas ?? feeWallets.map(() => 0);
  const referral = opts.referral;
  const memoIndex = referral ? 5 + feeWallets.length : -1;
  const accountKeys = [
    WALLET,
    ATA,
    mint,
    programId,
    TOKEN_PROGRAM,
    ...feeWallets,
    ...(referral ? [REFERRAL_MEMO_PROGRAM_ID, referral.address] : []),
  ];
  const preBalances = [
    walletPre,
    0,
    1,
    1,
    1,
    ...feeWallets.map(() => 0),
    ...(referral ? [1, 0] : []),
  ];
  const postBalances = [
    walletPost,
    rent,
    1,
    1,
    1,
    ...feeWalletDeltas,
    ...(referral ? [1, referral.lamports] : []),
  ];
  const preTokenBalances =
    tokenDelta > BigInt(0) && rent > 0
      ? []
      : [
          {
            accountIndex: 1,
            mint,
            owner: WALLET,
            uiTokenAmount: { amount: "1000000", decimals: 9 },
          },
        ];
  const postTokenBalances = [
    {
      accountIndex: 1,
      mint,
      owner: WALLET,
      uiTokenAmount: { amount: tokenDelta.toString(), decimals: 9 },
    },
  ];

  return {
    slot,
    blockTime,
    meta: {
      err,
      fee,
      preBalances,
      postBalances,
      preTokenBalances,
      postTokenBalances,
    },
    transaction: {
      message: {
        accountKeys,
        ...(referral
          ? {
              instructions: [
                {
                  programIdIndex: memoIndex,
                  accounts: [],
                  data: bs58.encode(
                    Buffer.from(`${REFERRAL_MEMO_PREFIX}${referral.address}`, "utf8")
                  ),
                },
              ],
            }
          : {}),
      },
    },
  } as unknown as VersionedTransactionResponse;
}

describe("parseLiquidDepositTransaction", () => {
  it("derives the real Marinade deposit, excluding fee and ATA rent", () => {
    const result = parseLiquidDepositTransaction(
      makeTx(),
      WALLET,
      "marinade",
      "rYQ4BBvbx5KMo7NeRkmQko53mmdMLmpwCbXd6hGZ5d84zXogour8WmnWuJQMC9imAMQgULYTtTdu7XG2fxrznLA"
    );
    expect(result).toMatchObject({
      provider: "marinade",
      depositedSol: 0.09,
      tokensReceived: 0.063429815,
      mint: MSOL_MINT,
    });
    expect(result?.blockTimeMs).toBe(1_764_357_527_000);
  });

  it("parses a Jito deposit with its own program and mint", () => {
    const result = parseLiquidDepositTransaction(
      makeTx({
        programId: JITO_PROGRAM,
        mint: JITO_MINT,
        walletPre: 191_584_082,
        walletPost: 100_085_642,
        rent: 1_488_440,
        fee: 10_000,
        tokenDelta: BigInt(68_595_283),
      }),
      WALLET,
      "jito",
      "SVKZKQ7tiQDU6NSPy4BYzSR5fYvNfyqsW5WsXu41WT4oyRwpZP11m54vp3E7wfwTZ85AiL19RN1Y9rDR5brimvd"
    );
    expect(result).toMatchObject({
      provider: "jito",
      depositedSol: 0.09,
      tokensReceived: 0.068595283,
      mint: JITO_MINT,
    });
  });

  it("handles a later deposit when the token account already exists", () => {
    const result = parseLiquidDepositTransaction(
      makeTx({ rent: 0, walletPre: 90_010_000, walletPost: 5_000, tokenDelta: BigInt(60_000_000) }),
      WALLET,
      "marinade",
      "later-deposit"
    );
    expect(result?.depositedSol).toBeCloseTo(0.09, 9);
  });

  it("ignores failed transactions", () => {
    expect(
      parseLiquidDepositTransaction(
        makeTx({ err: { InstructionError: [0, "custom"] } }),
        WALLET,
        "marinade",
        "failed"
      )
    ).toBeNull();
  });

  it("ignores transactions that do not touch the verified provider program", () => {
    expect(
      parseLiquidDepositTransaction(
        makeTx({ programId: "SomeOtherProgram111111111111111111111111111" }),
        WALLET,
        "marinade",
        "wrong-program"
      )
    ).toBeNull();
  });

  it("ignores transactions where the wallet receives no provider token", () => {
    expect(
      parseLiquidDepositTransaction(
        makeTx({ tokenDelta: BigInt(0) }),
        WALLET,
        "marinade",
        "no-tokens"
      )
    ).toBeNull();
  });

  it("ignores fee/rent-only dust", () => {
    const result = parseLiquidDepositTransaction(
      makeTx({ walletPre: 1_500_000, walletPost: 5_000, rent: 1_488_440, tokenDelta: BigInt(1) }),
      WALLET,
      "marinade",
      "dust"
    );
    expect(result).toBeNull();
  });

  it("parses a v0 deposit even when address-table lookups are unresolved", () => {
    // Real wallet histories contain v0 transactions whose getAccountKeys()
    // throws "address table lookups were not resolved". The provider program,
    // mint and wallet are static keys, so parsing must still succeed and,
    // crucially, must never throw (which would drop the whole history read).
    const base = makeTx();
    const staticKeys = [WALLET, ATA, MSOL_MINT, MARINADE_PROGRAM, TOKEN_PROGRAM].map(
      (k) => new PublicKey(k)
    );
    const v0 = {
      ...base,
      transaction: {
        message: {
          staticAccountKeys: staticKeys,
          getAccountKeys: () => {
            throw new Error("Failed to get account keys because address table lookups were not resolved");
          },
        },
      },
    } as unknown as VersionedTransactionResponse;

    expect(() =>
      parseLiquidDepositTransaction(v0, WALLET, "marinade", "v0-deposit")
    ).not.toThrow();
    expect(parseLiquidDepositTransaction(v0, WALLET, "marinade", "v0-deposit")).toMatchObject({
      provider: "marinade",
      depositedSol: 0.09,
      tokensReceived: 0.063429815,
    });
  });

  it("excludes the disclosed platform fee from the deposit basis used for growth", () => {
    // 0.09 SOL staked + 0.0001 SOL fee (0.08 treasury + 0.02 buyback). The
    // wallet paid 0.0901 SOL, but only 0.09 was actually invested. Counting the
    // fee as "invested" would make a healthy position look like a small loss.
    vi.stubEnv("NEXT_PUBLIC_LIQUID_STAKING_BUYBACK_WALLET", BUYBACK);
    const signature = "deposit-with-platform-fee";
    const result = parseLiquidDepositTransaction(
      makeTx({
        walletPre: 100_185_642, // original + 100_000 lamports fee
        feeWallets: [MULOCOIN.creatorWallet, BUYBACK],
        feeWalletDeltas: [80_000, 20_000],
      }),
      WALLET,
      "marinade",
      signature
    );
    expect(result?.depositedSol).toBeCloseTo(0.09, 9);
  });

  it("excludes a directly-paid referral from the deposit basis", () => {
    // 0.09 SOL staked + 0.0001 SOL total fee, split 60k treasury / 15k buyback
    // / 25k referrer. The wallet paid 0.0901 SOL, but only 0.09 was invested.
    vi.stubEnv("NEXT_PUBLIC_LIQUID_STAKING_BUYBACK_WALLET", BUYBACK);
    const result = parseLiquidDepositTransaction(
      makeTx({
        walletPre: 100_185_642,
        feeWallets: [MULOCOIN.creatorWallet, BUYBACK],
        feeWalletDeltas: [60_000, 15_000],
        referral: { address: REFERRER, lamports: 25_000 },
      }),
      WALLET,
      "marinade",
      "deposit-with-user-referral"
    );
    expect(result?.depositedSol).toBeCloseTo(0.09, 9);
  });

  it("accepts deposits routed through the official Marinade referral program", () => {
    const result = parseLiquidDepositTransaction(
      makeTx({ programId: "MR2LqxoSbw831bNy68utpu5n4YqBH3AzDmddkgk9LQv" }),
      WALLET,
      "marinade",
      "referral-deposit"
    );
    expect(result?.depositedSol).toBeCloseTo(0.09, 9);
  });
});

afterEach(() => {
  vi.unstubAllEnvs();
});
