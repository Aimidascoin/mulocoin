import { assertServerOnly } from "@/lib/server-safe";
import {
  createHmac,
  createHash,
  createPublicKey,
  randomBytes,
  timingSafeEqual,
  verify as cryptoVerify,
} from "node:crypto";
import { PublicKey } from "@solana/web3.js";

assertServerOnly();

/**
 * Per-user wallet authentication for the rewards terminal. Mirrors the
 * admin challenge pattern (stateless HMAC-signed nonces, Ed25519 verification
 * with node:crypto, no new dependencies) with two deliberate differences:
 * a distinct message prefix so admin challenges are never valid here, and no
 * creator-wallet restriction — any wallet may earn points.
 *
 * Nonce single-use is enforced globally in the Redis ledger (best-effort
 * per-instance set is not enough once claims have value).
 */

const NONCE_TTL_MS = 10 * 60 * 1000;
const ED25519_SPKI_PREFIX = Buffer.from("302a300506032b6570032100", "hex");
const TOKEN_VERSION = "v1";
const NONCE_EX_SECONDS = 15 * 60;

let cachedSecret: Buffer | null = null;

function challengeSecret(): Buffer {
  if (cachedSecret) return cachedSecret;
  const configured = process.env.REWARDS_CHALLENGE_SECRET?.trim();
  if (configured) {
    cachedSecret = Buffer.from(configured, "utf8");
    return cachedSecret;
  }
  const fallback = process.env.HELIUS_API_KEY?.trim();
  if (fallback) {
    cachedSecret = Buffer.from(`mulo:rewards:${fallback}`, "utf8");
    return cachedSecret;
  }
  if (process.env.NODE_ENV === "production") {
    throw new Error("REWARDS_CHALLENGE_SECRET (or HELIUS_API_KEY) must be set.");
  }
  cachedSecret = randomBytes(32);
  return cachedSecret;
}

export function invalidateRewardsChallengeSecret(): void {
  cachedSecret = null;
}

interface NoncePayload {
  a: string;
  n: string;
  e: number;
}

const b64url = (input: Buffer): string => input.toString("base64url");

function signPayload(encodedPayload: string): Buffer {
  return createHmac("sha256", challengeSecret()).update(encodedPayload).digest();
}

function encodeToken(payload: NoncePayload): string {
  const encodedPayload = b64url(Buffer.from(JSON.stringify(payload), "utf8"));
  return `${TOKEN_VERSION}.${encodedPayload}.${b64url(signPayload(encodedPayload))}`;
}

function decodeToken(token: string): { ok: true; payload: NoncePayload } | { ok: false; reason: string } {
  const parts = token.split(".");
  if (parts.length !== 3 || parts[0] !== TOKEN_VERSION) {
    return { ok: false, reason: "Malformed challenge." };
  }
  const [, encodedPayload, encodedSignature] = parts;
  let provided: Buffer;
  try {
    provided = Buffer.from(encodedSignature, "base64url");
  } catch {
    return { ok: false, reason: "Malformed challenge." };
  }
  const expected = signPayload(encodedPayload);
  if (provided.length !== expected.length || !timingSafeEqual(provided, expected)) {
    return { ok: false, reason: "Challenge signature is invalid." };
  }
  try {
    const decoded = JSON.parse(Buffer.from(encodedPayload, "base64url").toString("utf8")) as Partial<NoncePayload>;
    if (typeof decoded.a !== "string" || typeof decoded.n !== "string" || typeof decoded.e !== "number") {
      return { ok: false, reason: "Malformed challenge." };
    }
    return { ok: true, payload: { a: decoded.a, n: decoded.n, e: decoded.e } };
  } catch {
    return { ok: false, reason: "Malformed challenge." };
  }
}

function buildMessage(address: string, nonce: string): string {
  return `MuloCoin Rewards\nWallet: ${address}\nNonce: ${nonce}`;
}

export function generateRewardsNonce(address: string): { nonce: string; expiresAt: number; message: string } {
  const expiresAt = Date.now() + NONCE_TTL_MS;
  const nonce = encodeToken({ a: address, n: randomBytes(16).toString("hex"), e: expiresAt });
  return { nonce, expiresAt, message: buildMessage(address, nonce) };
}

/** Hash identifying a nonce for the global spent-set (never stores the token itself). */
export function nonceSpentHash(nonce: string): string {
  return createHash("sha256").update(nonce).digest("hex");
}

export function verifyRewardsSignature(input: {
  address: string;
  nonce: string;
  signature: string;
}): { ok: boolean; reason?: string } {
  let pubkey: PublicKey | null = null;
  try {
    pubkey = new PublicKey(input.address);
  } catch {
    return { ok: false, reason: "Invalid wallet address." };
  }

  const decoded = decodeToken(input.nonce);
  if (!decoded.ok) return { ok: false, reason: decoded.reason };
  const { payload } = decoded;
  if (payload.a !== input.address) return { ok: false, reason: "Challenge nonce mismatch." };
  if (payload.e < Date.now()) return { ok: false, reason: "Challenge expired. Request a new one." };

  const hex = input.signature.startsWith("0x") ? input.signature.slice(2) : input.signature;
  const hexDecoded = Buffer.from(hex, "hex");
  let signature: Buffer | null = hexDecoded.length === 64 ? hexDecoded : null;
  if (!signature) {
    const b64 = Buffer.from(input.signature, "base64");
    if (b64.length === 64) signature = b64;
  }
  if (!signature) return { ok: false, reason: "Invalid signature encoding or length." };

  const keyObject = createPublicKey({
    key: Buffer.concat([ED25519_SPKI_PREFIX, pubkey.toBytes()]),
    format: "der",
    type: "spki",
  });
  let valid = false;
  try {
    valid = cryptoVerify(null, Buffer.from(buildMessage(payload.a, input.nonce), "utf8"), keyObject, signature);
  } catch {
    valid = false;
  }
  if (!valid) return { ok: false, reason: "Signature verification failed." };
  return { ok: true };
}

export { NONCE_EX_SECONDS };
