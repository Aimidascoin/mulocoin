import { describe, expect, it } from "vitest";
import {
  buildTokenMetadata,
  buildTokenMetadataUri,
  resolveLaunchDescription,
  validateBuyAmountSol,
  validateLaunchIdentity,
} from "./metadata";

describe("validateLaunchIdentity", () => {
  it("accepts a normal name + symbol", () => {
    expect(validateLaunchIdentity({ tokenName: "MuloCoin", tokenSymbol: "MULO" })).toBeNull();
  });
  it("rejects empty name or symbol", () => {
    expect(validateLaunchIdentity({ tokenName: "", tokenSymbol: "MULO" })).toMatch(/name/);
    expect(validateLaunchIdentity({ tokenName: "MuloCoin", tokenSymbol: "" })).toMatch(/symbol/);
  });
  it("enforces Metaplex length limits", () => {
    expect(validateLaunchIdentity({ tokenName: "X".repeat(33), tokenSymbol: "MULO" })).toMatch(/32/);
    expect(validateLaunchIdentity({ tokenName: "MuloCoin", tokenSymbol: "ABCDEFGHIJK" })).toMatch(/10/);
  });
  it("rejects non-alphanumeric symbols", () => {
    expect(validateLaunchIdentity({ tokenName: "MuloCoin", tokenSymbol: "MU-LO" })).toMatch(/letters/);
  });
});

describe("buildTokenMetadata", () => {
  it("produces the Metaplex JSON shape with defaults", () => {
    const meta = buildTokenMetadata({ name: "MuloCoin", symbol: "MULO", description: "web3" });
    expect(meta.name).toBe("MuloCoin");
    expect(meta.symbol).toBe("MULO");
    expect(meta.description).toBe("web3");
    expect(meta.image).toMatch(/mulocoin-community-coin\.jpg$/);
    expect(meta.seller_fee_basis_points).toBe(0);
    expect(meta.properties.category).toBe("community");
  });
  it("trims inputs and omits empty socials", () => {
    const meta = buildTokenMetadata({
      name: " MuloCoin ",
      symbol: " MULO ",
      twitter: "https://x.com/MuloCoin",
    });
    expect(meta.name).toBe("MuloCoin");
    expect(meta.symbol).toBe("MULO");
    expect(meta.twitter).toBe("https://x.com/MuloCoin");
    expect(meta.telegram).toBe("");
    expect(meta.extensions.twitter).toBe("https://x.com/MuloCoin");
  });
});

describe("buildTokenMetadataUri", () => {
  it("builds an absolute metadata URL from input", () => {
    const uri = buildTokenMetadataUri("https://www.mulocoin.online", {
      name: "MuloCoin",
      symbol: "MULO",
      description: "hello world",
    });
    expect(uri.startsWith("https://www.mulocoin.online/api/dbc/metadata?")).toBe(true);
    expect(uri).toContain("token_name=MuloCoin");
    expect(uri).toContain("token_symbol=MULO");
    expect(uri).toContain("description=hello+world");
  });
});

describe("resolveLaunchDescription", () => {
  it("returns the canonical MUVA description for the MUVA launch", () => {
    const desc = resolveLaunchDescription("Mulo Vault", "MUVA");
    expect(desc).toMatch(/Meteora DBC/);
    expect(desc).toContain("fixed 1 billion token supply");
  });
  it("is case and whitespace insensitive", () => {
    expect(resolveLaunchDescription("  mulo vault ", " muva ")).toMatch(/treasury/);
  });
  it("returns undefined for unknown launches", () => {
    expect(resolveLaunchDescription("Something Else", "XYZ")).toBeUndefined();
  });
});

describe("validateBuyAmountSol", () => {
  it("accepts positive amounts up to 5 SOL", () => {
    expect(validateBuyAmountSol(0.1)).toBe(0.1);
    expect(validateBuyAmountSol(5)).toBe(5);
  });
  it("rejects zero, negatives, NaN and over 5", () => {
    expect(validateBuyAmountSol(0)).toBeNull();
    expect(validateBuyAmountSol(-1)).toBeNull();
    expect(validateBuyAmountSol(5.1)).toBeNull();
    expect(validateBuyAmountSol(Number.NaN)).toBeNull();
  });
});