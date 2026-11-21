import { afterEach, describe, expect, it, vi } from "vitest";
import { LAMPORTS_PER_SOL, PublicKey, SystemInstruction } from "@solana/web3.js";
import { MULOCOIN } from "@/lib/mulocoin";
import {
  buildPlatformFeeInstructions,
  computePlatformFee,
  feeLamportsToSol,
} from "./platform-fee";
import { getLiquidStakingRevenueConfig } from "./revenue-config";
import type { LiquidStakingRevenueConfig } from "./revenue-config";

const TREASURY = MULOCOIN.creatorWallet;
const BUYBACK = "CjuMwbNp1fR2MKLiSFA1PqJJfYN6My3BkDHaj8zQLQKn";
const REFERRER = "2iAaVEBXrnpVMNAH8JgSVfUaNr61kzDoMqhCUUDjqkZ2";
const PAYER = new PublicKey("7GtSarEHjTJ6RC7L2bYfkNr5SXMBy98Kp7fr971apEPG");

function cfg(overrides: Partial<LiquidStakingRevenueConfig> = {}): LiquidStakingRevenueConfig {
  return {
    feeBps: 10,
    feePct: 0.1,
    enabled: true,
    treasuryAddress: TREASURY,
    buybackAddress: BUYBACK,
    buybackShare: 0.2,
    buybackBps: 2,
    referralShare: 0.25,
    marinadeReferralCode: null,
    jitoReferralAccount: null,
    ...overrides,
  };
}

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("computePlatformFee", () => {
  it("charges 0.1% on top of a deposit and splits 80/20 to treasury/buyback", () => {
    const amount = 0.1 * LAMPORTS_PER_SOL;
    const split = computePlatformFee(amount, cfg());
    expect(split).toEqual({
      totalLamports: 100_000,
      treasuryLamports: 80_000,
      buybackLamports: 20_000,
      referrerLamports: 0,
      referrerAddress: null,
      enabled: true,
    });
    expect(feeLamportsToSol(split.totalLamports)).toBe(0.0001);
  });

  it("returns zero when the fee is disabled — no hidden charges", () => {
    expect(computePlatformFee(LAMPORTS_PER_SOL, cfg({ enabled: false, feeBps: 0 }))).toEqual({
      totalLamports: 0,
      treasuryLamports: 0,
      buybackLamports: 0,
      referrerLamports: 0,
      referrerAddress: null,
      enabled: false,
    });
  });

  it("never charges on a zero/invalid amount", () => {
    expect(computePlatformFee(0, cfg()).totalLamports).toBe(0);
    expect(computePlatformFee(Number.NaN, cfg()).totalLamports).toBe(0);
    expect(computePlatformFee(-1, cfg()).totalLamports).toBe(0);
  });

  it("sends the whole fee to treasury when no separate buyback wallet is set", () => {
    const split = computePlatformFee(LAMPORTS_PER_SOL, cfg({ buybackAddress: TREASURY }));
    expect(split.totalLamports).toBe(1_000_000);
    expect(split.treasuryLamports).toBe(1_000_000);
    expect(split.buybackLamports).toBe(0);
  });

  it("carves out 25% of the fee for a referrer without increasing the total", () => {
    const split = computePlatformFee(0.1 * LAMPORTS_PER_SOL, cfg(), REFERRER);
    expect(split.totalLamports).toBe(100_000);
    expect(split.referrerLamports).toBe(25_000);
    expect(split.buybackLamports).toBe(15_000);
    expect(split.treasuryLamports).toBe(60_000);
    expect(split.referrerAddress).toBe(REFERRER);
    // Invariant: the three destinations always sum to the disclosed fee.
    expect(split.treasuryLamports + split.buybackLamports + split.referrerLamports).toBe(
      split.totalLamports
    );
  });

  it("keeps the full fee when no referrer is supplied", () => {
    const split = computePlatformFee(0.1 * LAMPORTS_PER_SOL, cfg(), null);
    expect(split.referrerLamports).toBe(0);
    expect(split.referrerAddress).toBeNull();
    expect(split.treasuryLamports + split.buybackLamports).toBe(split.totalLamports);
  });

  it("caps a misconfigured fee at 1%", () => {
    vi.stubEnv("NEXT_PUBLIC_LIQUID_STAKING_FEE_BPS", "999");
    const config = getLiquidStakingRevenueConfig();
    expect(config.feeBps).toBe(100);
    expect(computePlatformFee(LAMPORTS_PER_SOL, config).totalLamports).toBe(10_000_000);
  });

  it("treats a zero env value as disabled", () => {
    vi.stubEnv("NEXT_PUBLIC_LIQUID_STAKING_FEE_BPS", "0");
    const config = getLiquidStakingRevenueConfig();
    expect(config.enabled).toBe(false);
    expect(computePlatformFee(LAMPORTS_PER_SOL, config).totalLamports).toBe(0);
  });
});

describe("buildPlatformFeeInstructions", () => {
  it("builds two system transfers the wallet signs alongside the stake", () => {
    const split = computePlatformFee(0.1 * LAMPORTS_PER_SOL, cfg());
    const ixs = buildPlatformFeeInstructions({
      payer: PAYER,
      split,
      treasuryAddress: TREASURY,
      buybackAddress: BUYBACK,
    });
    expect(ixs).toHaveLength(2);
    const decoded = ixs.map((ix) => SystemInstruction.decodeTransfer(ix));
    expect(decoded.map((d) => Number(d.lamports))).toEqual([80_000, 20_000]);
    expect(decoded[0].toPubkey.toBase58()).toBe(TREASURY);
    expect(decoded[1].toPubkey.toBase58()).toBe(BUYBACK);
    expect(decoded.every((d) => d.fromPubkey.equals(PAYER))).toBe(true);
  });

  it("adds a third transfer paying the referrer directly from the same fee", () => {
    const split = computePlatformFee(0.1 * LAMPORTS_PER_SOL, cfg(), REFERRER);
    const ixs = buildPlatformFeeInstructions({
      payer: PAYER,
      split,
      treasuryAddress: TREASURY,
      buybackAddress: BUYBACK,
    });
    expect(ixs).toHaveLength(3);
    const decoded = ixs.map((ix) => SystemInstruction.decodeTransfer(ix));
    expect(decoded.map((d) => Number(d.lamports))).toEqual([60_000, 15_000, 25_000]);
    expect(decoded[2].toPubkey.toBase58()).toBe(REFERRER);
    expect(decoded.every((d) => d.fromPubkey.equals(PAYER))).toBe(true);
  });

  it("never builds a self-referral transfer back to the payer", () => {
    const selfPayer = new PublicKey(REFERRER);
    const split = computePlatformFee(0.1 * LAMPORTS_PER_SOL, cfg(), REFERRER);
    const ixs = buildPlatformFeeInstructions({
      payer: selfPayer,
      split,
      treasuryAddress: TREASURY,
      buybackAddress: BUYBACK,
    });
    expect(ixs).toHaveLength(2);
    expect(
      ixs.map((ix) => SystemInstruction.decodeTransfer(ix).toPubkey.equals(selfPayer))
    ).toEqual([false, false]);
  });

  it("builds no instructions when the fee is off — exits are never charged", () => {
    expect(
      buildPlatformFeeInstructions({
        payer: PAYER,
        split: computePlatformFee(LAMPORTS_PER_SOL, cfg({ enabled: false })),
        treasuryAddress: TREASURY,
        buybackAddress: BUYBACK,
      })
    ).toEqual([]);
  });

  it("fails safe (no fee transfer) when the treasury address is invalid", () => {
    const ixs = buildPlatformFeeInstructions({
      payer: PAYER,
      split: computePlatformFee(LAMPORTS_PER_SOL, cfg()),
      treasuryAddress: "not-a-public-key",
      buybackAddress: BUYBACK,
    });
    expect(ixs).toEqual([]);
  });
});
