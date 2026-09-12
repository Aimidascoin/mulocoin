import { describe, expect, it } from "vitest";
import { randomBytes } from "node:crypto";
import {
  generateAdminNonce,
  verifyAdminSignature,
} from "@/lib/security/admin-auth";
import { CREATOR_WALLET } from "@/lib/constants";

const STRANGER_WALLET = "11111111111111111111111111111111";

describe("admin nonce issuance", () => {
  it("issues a 32-char hex nonce with an embedded message", () => {
    const challenge = generateAdminNonce(CREATOR_WALLET);
    expect(challenge.nonce).toMatch(/^[0-9a-f]{32}$/);
    expect(challenge.expiresAt).toBeGreaterThan(Date.now());
    expect(challenge.message).toContain(CREATOR_WALLET);
    expect(challenge.message).toContain(challenge.nonce);
  });
});

describe("admin signature verification", () => {
  it("rejects a wallet with no pending challenge", () => {
    const result = verifyAdminSignature({
      address: STRANGER_WALLET,
      nonce: randomBytes(16).toString("hex"),
      signature: "00".repeat(64),
    });
    expect(result.ok).toBe(false);
    expect(result.reason).toContain("No pending admin challenge");
  });

  it("rejects an invalid wallet address upfront", () => {
    expect(
      verifyAdminSignature({ address: "not-a-valid-key", nonce: "x", signature: "y" }).ok
    ).toBe(false);
  });

  it("rejects a mismatched nonce", () => {
    const challenge = generateAdminNonce(CREATOR_WALLET);
    const result = verifyAdminSignature({
      address: CREATOR_WALLET,
      nonce: `${challenge.nonce[0] === "f" ? "e" : "f"}${challenge.nonce.slice(1)}`,
      signature: "00".repeat(64),
    });
    expect(result.ok).toBe(false);
    expect(result.reason).toBe("Challenge nonce mismatch.");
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

  it("consumes the nonce after one verification attempt", () => {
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
    expect(replayed.reason).toContain("No pending admin challenge");
  });
});