/**
 * SOLMINER Pro wallet authentication + entitlement tokens (server-only).
 *
 * Mirrors the rewards challenge pattern (stateless HMAC-signed tokens,
 * Ed25519 verification with node:crypto, no new dependencies) with strict
 * domain separation: distinct message prefix, secret fallback chain, and
 * HMAC domains for nonces vs entitlement tokens, so a rewards/admin
 * challenge can never be replayed here (and vice versa).
 *
 * Flow: issue a 10-minute nonce -> wallet signs the message -> verify the
 * signature once, check on-chain eligibility (see
 * `services/premium/eligibility`), then mint a 24h entitlement token.
 * Nonces are stateless within their short window: a replayed triple could
 * only re-mint access for the same already-entitled wallet (no funds move),
 * which v1 accepts; the rewards terminal keeps the stricter global
 * single-use rule because claims have monetary value.
 */

import { assertServerOnly } from "@/lib/server-safe";
import {
  createHmac,
  createPublicKey,
  randomBytes,
  timingSafeEqual,
  verify as cryptoVerify,
} from "node:crypto";
import { PublicKey } from "@solana/web3.js";
import { PREMIUM_TOKEN_TTL_MS } from "./config";

assertServerOnly();

const NONCE_TTL_MS = 10 * 60 * 1000;
const TOKEN_VERSION = "v1";
const ED25519_SPKI_PREFIX = Buffer.from("302a300506032b6570032100", "hex");
const NONCE_DOMAIN = "premium-nonce";
const ENTITLEMENT_DOMAIN = "premium-entitlement";

let cachedSecret: Buffer | null = null;

function challengeSecret(): Buffer {
  if (cachedSecret) return cachedSecret;
  const configured =
    process.env.PREMIUM_AUTH_SECRET?.trim() ||
    process.env.REWARDS_CHALLENGE_SECRET?.trim();
  if (configured) {
    cachedSecret = Buffer.from(configured, "utf8");
    return cachedSecret;
  }
  const fallback = process.env.HELIUS_API_KEY?.trim();
  if (fallback) {
    cachedSecret = Buffer.from(`mulo:premium:${fallback}`, "utf8");
    return cachedSecret;
  }
  if (process.env.NODE_ENV === "production") {
    throw new Error("PREMIUM_AUTH_SECRET (or REWARDS_CHALLENGE_SECRET) must be set.");
  }
  cachedSecret = randomBytes(32);
  return cachedSecret;
}

/** Test hook: forget the cached secret after env changes. */
export function invalidatePremiumSecret(): void {
  cachedSecret = null;
}

function b64url(input: Buffer): string {
  return input.toString("base64url");
}

function sign(domain: string, encodedPayload: string): Buffer {
  return createHmac("sha256", challengeSecret())
    .update(`${domain}.${encodedPayload}`)
    .digest();
}

interface TokenPayload {
  a: string;
  e: number;
  n?: string;
  p?: string;
}

function encodeToken(domain: string, payload: TokenPayload): string {
  const encoded = b64url(Buffer.from(JSON.stringify(payload), "utf8"));
  return `${TOKEN_VERSION}.${encoded}.${b64url(sign(domain, encoded))}`;
}

function decodeToken(
  domain: string,
  token: string
): { ok: true; payload: TokenPayload } | { ok: false; reason: string } {
  const parts = token.split(".");
  if (parts.length !== 3 || parts[0] !== TOKEN_VERSION) {
    return { ok: false, reason: "Malformed token." };
  }
  const [, encodedPayload, encodedSignature] = parts;
  let provided: Buffer;
  try {
    provided = Buffer.from(encodedSignature, "base64url");
  } catch {
    return { ok: false, reason: "Malformed token." };
  }
  const expected = sign(domain, encodedPayload);
  if (provided.length !== expected.length || !timingSafeEqual(provided, expected)) {
    return { ok: false, reason: "Token signature is invalid." };
  }
  try {
    const decoded = JSON.parse(
      Buffer.from(encodedPayload, "base64url").toString("utf8")
    ) as Partial<TokenPayload>;
    if (typeof decoded.a !== "string" || typeof decoded.e !== "number") {
      return { ok: false, reason: "Malformed token." };
    }
    return {
      ok: true,
      payload: { a: decoded.a, e: decoded.e, n: decoded.n, p: decoded.p },
    };
  } catch {
    return { ok: false, reason: "Malformed token." };
  }
}

export function buildPremiumMessage(address: string, nonce: string): string {
  return `MuloCoin SOLMINER Pro\nWallet: ${address}\nNonce: ${nonce}`;
}

export function generatePremiumNonce(address: string): {
  nonce: string;
  expiresAt: number;
  message: string;
} {
  const expiresAt = Date.now() + NONCE_TTL_MS;
  const nonce = encodeToken(NONCE_DOMAIN, {
    a: address,
    n: randomBytes(16).toString("hex"),
    e: expiresAt,
  });
  return { nonce, expiresAt, message: buildPremiumMessage(address, nonce) };
}

export function verifyPremiumChallenge(input: {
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

  const decoded = decodeToken(NONCE_DOMAIN, input.nonce);
  if (!decoded.ok) return { ok: false, reason: decoded.reason };
  const { payload } = decoded;
  if (payload.a !== input.address) {
    return { ok: false, reason: "Challenge nonce mismatch." };
  }
  if (payload.e < Date.now()) {
    return { ok: false, reason: "Challenge expired. Request a new one." };
  }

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
    valid = cryptoVerify(
      null,
      Buffer.from(buildPremiumMessage(payload.a, input.nonce), "utf8"),
      keyObject,
      signature
    );
  } catch {
    valid = false;
  }
  if (!valid) return { ok: false, reason: "Signature verification failed." };
  return { ok: true };
}

export function issuePremiumToken(
  address: string,
  ttlMs: number = PREMIUM_TOKEN_TTL_MS
): { token: string; expiresAt: number } {
  const expiresAt = Date.now() + ttlMs;
  const token = encodeToken(ENTITLEMENT_DOMAIN, {
    a: address,
    e: expiresAt,
    p: "entitlement",
  });
  return { token, expiresAt };
}

export function verifyPremiumToken(
  token: string
): { wallet: string; expiresAt: number } | null {
  const decoded = decodeToken(ENTITLEMENT_DOMAIN, token);
  if (!decoded.ok) return null;
  if (decoded.payload.p !== "entitlement") return null;
  if (decoded.payload.e < Date.now()) return null;
  return { wallet: decoded.payload.a, expiresAt: decoded.payload.e };
}

/** Wallet from an `Authorization: Bearer <premium-token>` header, if valid. */
export function getPremiumWallet(request: Request): string | null {
  const header = request.headers.get("authorization");
  if (!header?.startsWith("Bearer ")) return null;
  return verifyPremiumToken(header.slice("Bearer ".length).trim())?.wallet ?? null;
}
