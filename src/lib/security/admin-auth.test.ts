import { describe, expect, it, vi } from "vitest";
import { generateKeyPairSync, randomBytes, sign } from "node:crypto";
import {
  generateAdminNonce,
  verifyAdminSignature,
} from "@/lib/security/admin-auth";
import { CREATOR_WALLET } from "@/lib/constants";
import { PublicKey } from "@solana/web3.js";

const STRANGER_WALLET = "11111111111111111111111111111111";

function newSigner(): { address: string; signMessage: (message: string) => string } {
  const { publicKey, privateKey } = generateKeyPairSync("ed25519");
  const der = publicKey.export({ format: "der", type: "spki" });
  const raw = der.subarray(der.length - 32);
  const address = new PublicKey(raw).toBase58();
  return {
    address,
    signMessage: (message: string) =>
      sign(null, Buffer.from(message, "utf8"), privateKey).toString("base64"),
  };
}

describe("admin nonce issuance", () => {
  it("issues a signed, self-describing challenge token", () => {
    const challenge = generateAdminNonce(CREATOR_WALLET);
    expect(challenge.nonce).toMatch(/^v1\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/);
    expect(challenge.expiresAt).toBeGreaterThan(Date.now());
    expect(challenge.message).toContain(CREATOR_WALLET);
    expect(challenge.message).toContain(challenge.nonce);
  });

  it("issues a unique challenge each time", () => {
    const first = generateAdminNonce(CREATOR_WALLET);
    const second = generateAdminNonce(CREATOR_WALLET);
    expect(first.nonce).not.toBe(second.nonce);
  });
});

describe("admin signature verification", () => {
  it("rejects a malformed/foreign nonce with no valid HMAC", () => {
    const result = verifyAdminSignature({
      address: STRANGER_WALLET,
      nonce: randomBytes(16).toString("hex"),
      signature: "00".repeat(64),
    });
    expect(result.ok).toBe(false);
    expect(result.reason).toContain("Malformed admin challenge");
  });

  it("rejects a forged challenge whose payload was tampered with", () => {
    const challenge = generateAdminNonce(CREATOR_WALLET);
    const [version, payload, signature] = challenge.nonce.split(".");
    const tamperedPayload = Buffer.from(
      JSON.stringify({ a: STRANGER_WALLET, n: "deadbeef", e: Date.now() + 60_000 })
    ).toString("base64url");
    const result = verifyAdminSignature({
      address: CREATOR_WALLET,
      nonce: `${version}.${tamperedPayload}.${signature}`,
      signature: "00".repeat(64),
    });
    expect(result.ok).toBe(false);
    expect(result.reason).toContain("signature is invalid");
    expect(payload).toBeTruthy();
  });

  it("rejects an invalid wallet address upfront", () => {
    expect(
      verifyAdminSignature({ address: "not-a-valid-key", nonce: "x", signature: "y" }).ok
    ).toBe(false);
  });

  it("rejects an expired challenge", () => {
    vi.useFakeTimers();
    try {
      const challenge = generateAdminNonce(CREATOR_WALLET);
      vi.setSystemTime(challenge.expiresAt + 1);
      const result = verifyAdminSignature({
        address: CREATOR_WALLET,
        nonce: challenge.nonce,
        signature: "00".repeat(64),
      });
      expect(result.ok).toBe(false);
      expect(result.reason).toContain("expired");
    } finally {
      vi.useRealTimers();
    }
  });

  it("rejects an undecodable signature", () => {
    const challenge = generateAdminNonce(CREATOR_WALLET);
    const result = verifyAdminSignature({
      address: CREATOR_WALLET,
      nonce: challenge.nonce,
      signature: "!!!not-encoding!!!",
    });
    expect(result.ok).toBe(false);
    expect(result.reason).toBe("Invalid signature encoding or length.");
  });

  it("rejects a well-formed but wrong signature", () => {
    const challenge = generateAdminNonce(CREATOR_WALLET);
    const result = verifyAdminSignature({
      address: CREATOR_WALLET,
      nonce: challenge.nonce,
      signature: randomBytes(64).toString("base64"),
    });
    expect(result.ok).toBe(false);
    expect(result.reason).toBe("Signature verification failed.");
  });

  it("rejects a valid signature from a non-creator wallet", () => {
    const signer = newSigner();
    const challenge = generateAdminNonce(signer.address);
    const result = verifyAdminSignature({
      address: signer.address,
      nonce: challenge.nonce,
      signature: signer.signMessage(challenge.message),
    });
    expect(result.ok).toBe(false);
    expect(result.reason).toContain("not the authorized creator wallet");
  });

  it("consumes the challenge after one verification attempt", () => {
    const challenge = generateAdminNonce(CREATOR_WALLET);
    const wrong = verifyAdminSignature({
      address: CREATOR_WALLET,
      nonce: challenge.nonce,
      signature: randomBytes(64).toString("base64"),
    });
    expect(wrong.ok).toBe(false);

    const replayed = verifyAdminSignature({
      address: CREATOR_WALLET,
      nonce: challenge.nonce,
      signature: randomBytes(64).toString("base64"),
    });
    expect(replayed.ok).toBe(false);
    expect(replayed.reason).toContain("already used");
  });
});