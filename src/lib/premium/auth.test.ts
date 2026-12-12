import { beforeAll, describe, expect, it } from "vitest";
import { createPrivateKey, sign as cryptoSign } from "node:crypto";
import { Keypair } from "@solana/web3.js";

import {
  generatePremiumNonce,
  getPremiumWallet,
  invalidatePremiumSecret,
  issuePremiumToken,
  verifyPremiumChallenge,
  verifyPremiumToken,
} from "./auth";

const wallet = Keypair.generate();
const address = wallet.publicKey.toBase58();
const other = Keypair.generate();

beforeAll(() => {
  process.env.PREMIUM_AUTH_SECRET = "test-premium-secret";
  invalidatePremiumSecret();
});

const ED25519_PKCS8_PREFIX = Buffer.from("302e020100300506032b657004220420", "hex");

function signRaw(keypair: Keypair, message: string): Buffer {
  const seed = Buffer.from(keypair.secretKey.subarray(0, 32));
  const privateKey = createPrivateKey({
    key: Buffer.concat([ED25519_PKCS8_PREFIX, seed]),
    format: "der",
    type: "pkcs8",
  });
  return cryptoSign(null, Buffer.from(message, "utf8"), privateKey) as Buffer;
}

// Real clients send base64 (see PremiumPanel); hex is also accepted.
function signMessage(keypair: Keypair, message: string): string {
  return signRaw(keypair, message).toString("base64");
}

describe("premium challenge", () => {
  it("verifies a correctly signed challenge", () => {
    const { nonce, message } = generatePremiumNonce(address);
    const signature = signMessage(wallet, message);
    expect(verifyPremiumChallenge({ address, nonce, signature }).ok).toBe(true);
    // Hex encoding is accepted too.
    const hex = signRaw(wallet, message).toString("hex");
    expect(verifyPremiumChallenge({ address, nonce, signature: hex }).ok).toBe(true);
  });

  it("rejects a signature from a different wallet", () => {
    const { nonce, message } = generatePremiumNonce(address);
    const signature = signMessage(other, message);
    expect(verifyPremiumChallenge({ address, nonce, signature }).ok).toBe(false);
  });

  it("rejects a nonce issued for another address", () => {
    const { nonce, message } = generatePremiumNonce(other.publicKey.toBase58());
    const signature = signMessage(other, message);
    expect(verifyPremiumChallenge({ address, nonce, signature }).ok).toBe(false);
  });

  it("rejects a tampered nonce", () => {
    const { nonce, message } = generatePremiumNonce(address);
    const signature = signMessage(wallet, message);
    const tampered = nonce.slice(0, -2) + (nonce.endsWith("aa") ? "bb" : "aa");
    expect(verifyPremiumChallenge({ address, nonce: tampered, signature }).ok).toBe(false);
  });

  it("rejects garbage signatures", () => {
    const { nonce } = generatePremiumNonce(address);
    expect(
      verifyPremiumChallenge({ address, nonce, signature: "not-a-signature" }).ok
    ).toBe(false);
  });
});

describe("premium entitlement token", () => {
  it("round-trips issue and verify", () => {
    const { token, expiresAt } = issuePremiumToken(address, 60_000);
    const verified = verifyPremiumToken(token);
    expect(verified?.wallet).toBe(address);
    expect(verified?.expiresAt).toBe(expiresAt);
  });

  it("rejects expired tokens", () => {
    const { token } = issuePremiumToken(address, -1000);
    expect(verifyPremiumToken(token)).toBeNull();
  });

  it("rejects nonce tokens presented as entitlements (domain separation)", () => {
    const { nonce } = generatePremiumNonce(address);
    expect(verifyPremiumToken(nonce)).toBeNull();
  });

  it("reads the wallet from an Authorization header", () => {
    const { token } = issuePremiumToken(address);
    const req = new Request("https://example.com/api/ai/validators", {
      headers: { authorization: `Bearer ${token}` },
    });
    expect(getPremiumWallet(req)).toBe(address);

    const anon = new Request("https://example.com/api/ai/validators");
    expect(getPremiumWallet(anon)).toBeNull();
  });
});
