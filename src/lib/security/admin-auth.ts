import { assertServerOnly } from "@/lib/server-safe";
import {
  createPublicKey,
  randomBytes,
  verify as cryptoVerify,
} from "node:crypto";
import { PublicKey } from "@solana/web3.js";
import { CREATOR_WALLET } from "@/lib/constants";

assertServerOnly();

const NONCE_TTL_MS = 5 * 60 * 1000;
const ED25519_SPKI_PREFIX = Buffer.from("302a300506032b6570032100", "hex");

const nonces = new Map<string, { nonce: string; expiresAt: number; message: string }>();

export function generateAdminNonce(address: string): {
  nonce: string;
  expiresAt: number;
  message: string;
} {
  const nonce = randomBytes(16).toString("hex");
  const message = `MuloCoin Admin Access\nWallet: ${address}\nNonce: ${nonce}`;
  const expiresAt = Date.now() + NONCE_TTL_MS;
  nonces.set(address, { nonce, expiresAt, message });
  setTimeout(
    () => {
      const current = nonces.get(address);
      if (current?.nonce === nonce) nonces.delete(address);
    },
    NONCE_TTL_MS + 1000
  );
  return { nonce, expiresAt, message };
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

  const stored = nonces.get(input.address);
  if (!stored) {
    return { ok: false, reason: "No pending admin challenge for this wallet." };
  }
  if (stored.nonce !== input.nonce) {
    return { ok: false, reason: "Challenge nonce mismatch." };
  }
  if (stored.expiresAt < Date.now()) {
    nonces.delete(input.address);
    return { ok: false, reason: "Challenge expired. Request a new one." };
  }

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

  const message = Buffer.from(stored.message, "utf8");
  let valid = false;
  try {
    valid = cryptoVerify("ed25519", message, keyObject, signature);
  } catch {
    valid = false;
  }
  nonces.delete(input.address);

  if (!valid) {
    return { ok: false, reason: "Signature verification failed." };
  }
  if (input.address !== CREATOR_WALLET) {
    return { ok: false, reason: "This wallet is not the authorized creator wallet." };
  }
  return { ok: true };
}