import { describe, expect, it } from "vitest";
import bs58 from "bs58";
import { MULOCOIN } from "@/lib/mulocoin";
import { JITO_ALLOWLIST, MARINADE_ALLOWLIST } from "@/lib/liquid-staking/security";
import type { LiquidStakingRevenueConfig } from "@/lib/liquid-staking/revenue-config";
import {
  buildReferralMemoInstruction,
  normalizeReferrer,
  parseReferralMemo,
  REFERRAL_MEMO_PREFIX,
  REFERRAL_MEMO_PROGRAM_ID,
} from "./referral";

const DEPOSITOR = "CjuMwbNp1fR2MKLiSFA1PqJJfYN6My3BkDHaj8zQLQKn";
const REFERRER = "2iAaVEBXrnpVMNAH8JgSVfUaNr61kzDoMqhCUUDjqkZ2";

function cfg(): LiquidStakingRevenueConfig {
  return {
    feeBps: 10,
    feePct: 0.1,
    enabled: true,
    treasuryAddress: MULOCOIN.creatorWallet,
    buybackAddress: "So11111111111111111111111111111111111111112",
    buybackShare: 0.2,
    buybackBps: 2,
    referralShare: 0.25,
    marinadeReferralCode: null,
    jitoReferralAccount: null,
  };
}

describe("normalizeReferrer", () => {
  it("returns the canonical address for a valid on-curve wallet", () => {
    expect(normalizeReferrer(`  ${REFERRER}  `, DEPOSITOR, cfg())).toBe(REFERRER);
  });

  it("rejects empty, non-string, malformed and off-curve addresses", () => {
    const config = cfg();
    expect(normalizeReferrer("", DEPOSITOR, config)).toBeNull();
    expect(normalizeReferrer(123, DEPOSITOR, config)).toBeNull();
    expect(normalizeReferrer("not-a-key", DEPOSITOR, config)).toBeNull();
    // Programs/PDAs are not wallets and must never receive a referral.
    expect(normalizeReferrer(MARINADE_ALLOWLIST.programId, DEPOSITOR, config)).toBeNull();
    expect(normalizeReferrer(REFERRAL_MEMO_PROGRAM_ID, DEPOSITOR, config)).toBeNull();
  });

  it("blocks self-referrals", () => {
    expect(normalizeReferrer(DEPOSITOR, DEPOSITOR, cfg())).toBeNull();
  });

  it("blocks our own fee wallets, provider programs, mints and pool accounts", () => {
    const config = cfg();
    const blocked = [
      config.treasuryAddress,
      config.buybackAddress,
      MARINADE_ALLOWLIST.programId,
      MARINADE_ALLOWLIST.referralProgramId,
      MARINADE_ALLOWLIST.tokenMint,
      JITO_ALLOWLIST.programId,
      JITO_ALLOWLIST.stakePool,
      JITO_ALLOWLIST.tokenMint,
      MULOCOIN.mint,
    ];
    for (const address of blocked) {
      expect(normalizeReferrer(address, DEPOSITOR, config)).toBeNull();
    }
  });
});

describe("referral memo", () => {
  it("encodes the referrer in a public memo instruction on the official memo program", () => {
    const ix = buildReferralMemoInstruction(REFERRER);
    expect(ix.programId.toBase58()).toBe(REFERRAL_MEMO_PROGRAM_ID);
    expect(ix.keys).toHaveLength(0);
    expect(Buffer.from(ix.data).toString("utf8")).toBe(`${REFERRAL_MEMO_PREFIX}${REFERRER}`);
  });

  it("round-trips through base58 RPC data and raw utf8 bytes", () => {
    const text = `${REFERRAL_MEMO_PREFIX}${REFERRER}`;
    expect(parseReferralMemo(bs58.encode(Buffer.from(text, "utf8")))).toBe(REFERRER);
    expect(parseReferralMemo(Buffer.from(text, "utf8"))).toBe(REFERRER);
  });

  it("ignores unrelated memos and malformed addresses", () => {
    expect(parseReferralMemo(bs58.encode(Buffer.from("hello world", "utf8")))).toBeNull();
    expect(parseReferralMemo(`${REFERRAL_MEMO_PREFIX}not-a-key`)).toBeNull();
    expect(parseReferralMemo(null)).toBeNull();
  });
});
