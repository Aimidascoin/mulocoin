import { describe, expect, it } from "vitest";
import {
  MARINADE_ALLOWLIST,
  JITO_ALLOWLIST,
  isAllowedMarinadeAddress,
  isAllowedJitoAddress,
  validateProviderMint,
  validateProviderProgram,
  isStale,
  MAX_EXCHANGE_RATE_AGE_MS,
} from "./security";

describe("liquid staking security — allowlists", () => {
  it("marinade program id matches verified address", () => {
    expect(MARINADE_ALLOWLIST.programId).toBe("MarBmsSgKXdrN1egZf5sqe1TMai9K1rChYNDJgjq7aD");
    expect(isAllowedMarinadeAddress(MARINADE_ALLOWLIST.programId, "programId")).toBe(true);
  });

  it("marinade mint matches verified address", () => {
    expect(MARINADE_ALLOWLIST.tokenMint).toBe("mSoLzYCxHdYgdzU16g5QSh3i5K3z3KZK7ytfqcJm7So");
    expect(validateProviderMint("marinade", MARINADE_ALLOWLIST.tokenMint)).toBe(true);
    expect(validateProviderMint("marinade", "FakeMint111111111111111111111111111111111")).toBe(false);
  });

  it("jito addresses match verified values", () => {
    expect(JITO_ALLOWLIST.programId).toBe("SPoo1Ku8WFXoNDMHPsrGSTSG1Y47rzgn41SLUNakuHy");
    expect(JITO_ALLOWLIST.tokenMint).toBe("J1toso1uCk3RLmjorhTtrVwY9HJ7X8V9yYac6Y7kGCPn");
    expect(validateProviderProgram("jito", JITO_ALLOWLIST.programId)).toBe(true);
    expect(validateProviderProgram("jito", "FakeProgram111111111111111111111111111111")).toBe(false);
  });

  it("rejects tampered addresses", () => {
    expect(isAllowedMarinadeAddress("MarBmsSgKXdrN1egZf5sqe1TMai9K1rChYNDJgjq7aE", "programId")).toBe(false);
    expect(isAllowedJitoAddress("SPoo1Ku8WFXoNDMHPsrGSTSG1Y47rzgn41SLUNakuHz", "stakePool")).toBe(false);
  });

  it("unknown provider rejected", () => {
    expect(validateProviderMint("marinade", JITO_ALLOWLIST.tokenMint)).toBe(false);
    expect(validateProviderProgram("jito", MARINADE_ALLOWLIST.programId)).toBe(false);
  });
});

describe("liquid staking security — staleness", () => {
  it("fresh data is not stale", () => {
    const now = 1_000_000;
    expect(isStale(now - 1000, MAX_EXCHANGE_RATE_AGE_MS, now)).toBe(false);
  });

  it("old data is stale", () => {
    const now = 1_000_000;
    expect(isStale(now - MAX_EXCHANGE_RATE_AGE_MS - 1, MAX_EXCHANGE_RATE_AGE_MS, now)).toBe(true);
  });

  it("max age is 5 minutes", () => {
    expect(MAX_EXCHANGE_RATE_AGE_MS).toBe(5 * 60 * 1000);
  });
});
