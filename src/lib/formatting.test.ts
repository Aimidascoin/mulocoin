import { describe, it, expect } from "vitest";
import {
  formatCompact,
  formatMulo,
  formatNumber,
  formatPercent,
  formatSol,
  isSolanaAddress,
  shortenAddress,
} from "@/lib/formatting";

const MULO_WALLET = "7xK8pL9mQ2Nw3TzRiKjD5GvUyBcXeF4SdoA";

describe("solana address validation", () => {
  it("accepts a well-formed base58 Solana address", () => {
    expect(isSolanaAddress(MULO_WALLET)).toBe(true);
    expect(isSolanaAddress("2u3LRs3fzgA75CfRpg3zSNmL5r5Ni4siu2gKpzqBpjet")).toBe(true);
  });

  it("rejects addresses that are too short or too long", () => {
    expect(isSolanaAddress("abc")).toBe(false);
    expect(isSolanaAddress("A".repeat(45))).toBe(false);
  });

  it("rejects strings with disallowed base58 characters", () => {
    expect(isSolanaAddress("0x9f01a03ab0b45caf504e3b9d89f1d9d0b5b2c4c6d8e7f5")).toBe(false);
    expect(isSolanaAddress("OOOOOOOOOOOOOOOOOOOOOOOOOOOOOOOOOOOOOOOOO")).toBe(false);
    expect(isSolanaAddress("lllllllllllllllllllllllllllllllllllllllll")).toBe(false);
  });

  it("rejects empty input", () => {
    expect(isSolanaAddress("")).toBe(false);
  });
});

describe("address formatting helpers", () => {
  it("shortens a long address", () => {
    expect(shortenAddress(MULO_WALLET)).toBe("7xK8...SdoA");
  });
});

describe("number formatting", () => {
  it("formats plain numbers with grouping", () => {
    expect(formatNumber(1234567.891, 2)).toBe("1,234,567.89");
  });

  it("formats compact notation", () => {
    expect(formatCompact(214_000)).toBe("214K");
  });

  it("formats percentages", () => {
    expect(formatPercent(3.42)).toBe("3.42%");
  });

  it("formats SOL amounts with 4 decimals", () => {
    expect(formatSol(1.23456789)).toMatch(/^1\.234[56]/);
  });

  it("formats MULO tokens", () => {
    expect(formatMulo(893)).toBe("893.00");
    expect(formatMulo(1_250_000)).toBe("1.25M");
  });
});