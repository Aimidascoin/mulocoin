import { assertServerOnly } from "@/lib/server-safe";
import {
  createHmac,
  createPublicKey,
  randomBytes,
  timingSafeEqual,
  verify as cryptoVerify,
} from "node:crypto";
import { PublicKey } from "@solana/web3.js";
import { CREATOR_WALLET } from "@/lib/constants";

assertServerOnly();

const NONCE_TTL_MS = 5 * 60 * 1000;
const ED25519_SPKI_PREFIX = Buffer.from("302a300506032b6570032100", "hex");
const TOKEN_VERSION = "v1";

// Stateless challenges: the nonce is a signed, self-describing token so any
// serverless instance can mint one and any other can verify it. Without this,
// the previous per-process Map made admin login fail whenever issuance and
// verification landed on different instances.
let cachedSecret: Buffer | null = null;

function challengeSecret(): Buffer {
  if (cachedSecret) return cachedSecret;

  const configured = process.env.ADMIN_CHALLENGE_SECRET?.trim();
  if (configured) {
    cachedSecret = Buffer.from(configured, "utf8");
    return cachedSecret;
  }

  // Fall back to an existing server-only secret so cross-instance verification
  // keeps working before ADMIN_CHALLENGE_SECRET is provisioned. Never a
  // hardcoded constant, and never a client-visible value.
  const fallback = process.env.HELIUS_API_KEY?.trim();
  if (fallback) {
    cachedSecret = Buffer.from(`mulo:admin:${fallback}`, "utf8");
    return cachedSecret;
  }

  if (process.env.NODE_ENV === "production") {
    throw new Error(
      "ADMIN_CHALLENGE_SECRET (or HELIUS_API_KEY) must be set to issue admin challenges."
    );
  }

  // Dev/test only: a per-process secret is fine because issuance and
  // verification share the process.
  cachedSecret = randomBytes(32);
  return cachedSecret;
}

export function invalidateAdminChallengeSecret(): void {
  cachedSecret = null;
}

// Stateless tokens cannot be globally single-use without a shared store, so we
// keep a best-effort spent set per instance. It catches replay on the instance
// that served the first attempt (the common case) without reintroducing the
// cross-instance issuance bug that a required pending-map caused.
const SPENT_TTL_MS = NONCE_TTL_MS + 60 * 1000;
const spent = new Map<string, number>();

function pruneSpent(now: number): void {
  for (const [token, expiresAt] of spent) {
    if (expiresAt < now) spent.delete(token);
  }
}

function markSpent(token: string): void {
  const now = Date.now();
  pruneSpent(now);
  spent.set(token, now + SPENT_TTL_MS);
}

function isSpent(token: string): boolean {
  const expiresAt = spent.get(token);
  if (expiresAt === undefined) return false;
  if (expiresAt < Date.now()) {
    spent.delete(token);
    return false;
  }
  return true;
}

interface NoncePayload {
  a: string;
  n: string;
  e: number;
}

function b64url(input: Buffer): string {
  return input.toString("base64url");
}

function signPayload(encodedPayload: string): Buffer {
  return createHmac("sha256", challengeSecret()).update(encodedPayload).digest();
}

function encodeToken(payload: NoncePayload): string {
  const encodedPayload = b64url(Buffer.from(JSON.stringify(payload), "utf8"));
  const signature = b64url(signPayload(encodedPayload));
  return `${TOKEN_VERSION}.${encodedPayload}.${signature}`;
}

function decodeToken(
  token: string
): { ok: true; payload: NoncePayload } | { ok: false; reason: string } {
  const parts = token.split(".");
  if (parts.length !== 3 || parts[0] !== TOKEN_VERSION) {
    return { ok: false, reason: "Malformed admin challenge." };
  }

  const [, encodedPayload, encodedSignature] = parts;

  let providedSignature: Buffer;
  try {
    providedSignature = Buffer.from(encodedSignature, "base64url");
  } catch {
    return { ok: false, reason: "Malformed admin challenge." };
  }

  const expectedSignature = signPayload(encodedPayload);
  if (
    providedSignature.length !== expectedSignature.length ||
    !timingSafeEqual(providedSignature, expectedSignature)
  ) {
    return { ok: false, reason: "Admin challenge signature is invalid." };
  }

  try {
    const decoded = JSON.parse(
      Buffer.from(encodedPayload, "base64url").toString("utf8")
    ) as Partial<NoncePayload>;
    if (
      typeof decoded.a !== "string" ||
      typeof decoded.n !== "string" ||
      typeof decoded.e !== "number"
    ) {
      return { ok: false, reason: "Malformed admin challenge." };
    }
    return { ok: true, payload: { a: decoded.a, n: decoded.n, e: decoded.e } };
  } catch {
    return { ok: false, reason: "Malformed admin challenge." };
  }
}

function buildMessage(address: string, nonce: string): string {
  return `MuloCoin Admin Access\nWallet: ${address}\nNonce: ${nonce}`;
}

export function generateAdminNonce(address: string): {
  nonce: string;
  expiresAt: number;
  message: string;
} {
  const expiresAt = Date.now() + NONCE_TTL_MS;
  const nonce = encodeToken({
    a: address,
    n: randomBytes(16).toString("hex"),
    e: expiresAt,
  });
  return { nonce, expiresAt, message: buildMessage(address, nonce) };
}

export function verifyAdminSignature(input: {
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
  if (!decoded.ok) {
    return { ok: false, reason: decoded.reason };
  }
  const { payload } = decoded;

  if (isSpent(input.nonce)) {
    return { ok: false, reason: "Challenge already used. Request a new one." };
  }

  if (payload.a !== input.address) {
    return { ok: false, reason: "Challenge nonce mismatch." };
  }
  if (payload.e < Date.now()) {
    return { ok: false, reason: "Challenge expired. Request a new one." };
  }

  // Consume the challenge on any well-formed attempt, mirroring the previous
  // single-use behavior and preventing replay of a captured credential.
  markSpent(input.nonce);

  const hexCandidate = input.signature.startsWith("0x")
    ? input.signature.slice(2)
    : input.signature;
  const hexDecoded = Buffer.from(hexCandidate, "hex");
  let signature: Buffer | null = hexDecoded.length === 64 ? hexDecoded : null;
  if (!signature) {
    const base64Decoded = Buffer.from(input.signature, "base64");
    if (base64Decoded.length === 64) signature = base64Decoded;
  }
  if (!signature) {
    return { ok: false, reason: "Invalid signature encoding or length." };
  }

  const keyObject = createPublicKey({
    key: Buffer.concat([ED25519_SPKI_PREFIX, pubkey.toBytes()]),
    format: "der",
    type: "spki",
  });

  const message = Buffer.from(buildMessage(payload.a, input.nonce), "utf8");
  let valid = false;
  try {
    // Ed25519 keys must be verified with a null digest; passing "ed25519"
    // throws ERR_CRYPTO_INVALID_DIGEST on modern Node.
    valid = cryptoVerify(null, message, keyObject, signature);
  } catch {
    valid = false;
  }

  if (!valid) {
    return { ok: false, reason: "Signature verification failed." };
  }
  if (input.address !== CREATOR_WALLET) {
    return { ok: false, reason: "This wallet is not the authorized creator wallet." };
  }
  return { ok: true };
}
