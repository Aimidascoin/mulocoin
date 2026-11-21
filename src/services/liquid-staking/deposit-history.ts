// Reconstruct real liquid-staking deposits from Solana mainnet history.
//
// The browser-local cost basis can be cleared (or never written) — for example
// when a deposit was made before a fix shipped, or after "Forget saved record".
// The chain never forgets. This module reads the wallet's own signed deposit
// transactions and derives the SOL actually deposited, without ever trusting a
// browser-supplied amount.
//
// A transaction only counts as a deposit when ALL of these hold:
//   1. it succeeded (no on-chain error),
//   2. it touched the provider's VERIFIED program id and token mint,
//   3. the connected wallet received a positive amount of that provider token,
//   4. the wallet's SOL debit minus network fee minus new token-account rent is
//      a positive, non-dust amount.
// Nothing here moves funds or signs anything — it is a read-only reconstruction.

import { assertServerOnly } from "@/lib/server-safe";
import { PublicKey, type VersionedTransactionResponse } from "@solana/web3.js";
import { getServerConnection } from "@/services/solana/server";
import { JITO_ALLOWLIST, MARINADE_ALLOWLIST } from "@/lib/liquid-staking/security";
import { getLiquidStakingRevenueConfig } from "@/lib/liquid-staking/revenue-config";
import {
  parseReferralMemo,
  REFERRAL_MEMO_PROGRAM_ID,
} from "@/lib/liquid-staking/referral";
import type { LiquidDeposit, LiquidStakingProviderId } from "@/lib/liquid-staking/types";

assertServerOnly();

const LAMPORTS_PER_SOL = 1_000_000_000;
const TOKEN_DECIMALS = 9;
const SIGNATURE_LIMIT = 25;
const BATCH_SIZE = 5;
const CACHE_TTL_MS = 60_000;

/** Minimum derived deposit (0.001 SOL) — filters fee/rent-only dust. */
const MIN_DEPOSIT_LAMPORTS = 1_000_000;

const PROVIDER_CONFIG: Record<
  LiquidStakingProviderId,
  { programId: string; mint: string }
> = {
  marinade: { programId: MARINADE_ALLOWLIST.programId, mint: MARINADE_ALLOWLIST.tokenMint },
  jito: { programId: JITO_ALLOWLIST.programId, mint: JITO_ALLOWLIST.tokenMint },
};

interface TokenBalance {
  accountIndex: number;
  mint: string;
  owner: string;
  amount: bigint;
}

function keyToString(key: unknown): string | null {
  if (typeof key === "string") return key;
  if (key instanceof PublicKey) return key.toBase58();
  if (key && typeof key === "object" && "pubkey" in key) {
    const pubkey = (key as { pubkey: unknown }).pubkey;
    if (pubkey instanceof PublicKey) return pubkey.toBase58();
    if (typeof pubkey === "string") return pubkey;
  }
  return null;
}

function toBigInt(value: unknown): bigint {
  const zero = BigInt(0);
  if (typeof value === "bigint") return value;
  if (typeof value === "number" && Number.isFinite(value)) return BigInt(Math.trunc(value));
  if (typeof value === "string" && value.trim() !== "") {
    try {
      return BigInt(value);
    } catch {
      return zero;
    }
  }
  return zero;
}

function readTokenBalances(list: unknown): TokenBalance[] {
  if (!Array.isArray(list)) return [];
  const out: TokenBalance[] = [];
  for (const item of list) {
    if (!item || typeof item !== "object") continue;
    const rec = item as Record<string, unknown>;
    const mint = typeof rec.mint === "string" ? rec.mint : null;
    const owner = typeof rec.owner === "string" ? rec.owner : null;
    if (!mint || !owner) continue;
    const accountIndex =
      typeof rec.accountIndex === "number" ? rec.accountIndex : -1;
    const amount = toBigInt((rec.uiTokenAmount as Record<string, unknown> | undefined)?.amount);
    out.push({ accountIndex, mint, owner, amount });
  }
  return out;
}

/**
 * Collect every account key a transaction touched, as base58 strings.
 *
 * Legacy messages expose `accountKeys`; v0 messages expose `staticAccountKeys`
 * plus a `getAccountKeys()` that THROWS when address-table lookups were not
 * resolved. The provider program, mint and fee-payer wallet are always static
 * keys, so those are enough for our checks. Loaded addresses are added on a
 * strictly best-effort basis. This function must never throw.
 */
function extractAccountKeys(tx: VersionedTransactionResponse): string[] {
  const message = tx.transaction.message as unknown as {
    accountKeys?: unknown[];
    staticAccountKeys?: unknown[];
    getAccountKeys?: (args?: unknown) => unknown[];
  };
  const keys = new Set<string>();
  const add = (list: unknown) => {
    if (!Array.isArray(list)) return;
    for (const key of list) {
      const str = keyToString(key);
      if (str) keys.add(str);
    }
  };

  // Static keys are always present and need no lookup resolution.
  add(message.staticAccountKeys);
  add(message.accountKeys);

  if (typeof message.getAccountKeys === "function") {
    try {
      const meta = tx.meta as unknown as {
        loadedAddresses?: { writable: string[]; readonly: string[] };
      };
      const loaded = meta?.loadedAddresses;
      add(
        loaded && Array.isArray(loaded.writable) && Array.isArray(loaded.readonly)
          ? message.getAccountKeys({ accountKeysFromLookups: loaded })
          : message.getAccountKeys()
      );
    } catch {
      // Unresolved / mismatched lookups — the static keys are sufficient.
    }
  }

  return [...keys];
}

/**
 * Read the wallet named in our referral memo, if this deposit carried one.
 * The memo is public and part of the signed transaction, so the history reader
 * knows exactly which SOL balance delta was a referral (not staked SOL).
 * Never throws: a malformed memo is simply ignored.
 */
function findReferrerInTx(
  tx: VersionedTransactionResponse,
  accountKeys: string[]
): string | null {
  try {
    const message = tx.transaction.message as unknown as {
      instructions?: Array<{ programIdIndex?: number; data?: unknown }>;
    };
    const instructions = Array.isArray(message.instructions) ? message.instructions : [];
    for (const ix of instructions) {
      if (!ix || typeof ix !== "object") continue;
      if (accountKeys[ix.programIdIndex ?? -1] !== REFERRAL_MEMO_PROGRAM_ID) continue;
      const referrer = parseReferralMemo(ix.data);
      if (referrer) return referrer;
    }
  } catch {
    // Ignore malformed instruction data; the deposit itself still counts.
  }
  return null;
}

/**
 * Parse one transaction into a verified deposit, or null when it is not one.
 * Exported for deterministic unit tests — no RPC needed. Never throws: one
 * malformed or versioned transaction must not drop the whole history read.
 */
export function parseLiquidDepositTransaction(
  tx: VersionedTransactionResponse | null | undefined,
  wallet: string,
  provider: LiquidStakingProviderId,
  signature: string
): LiquidDeposit | null {
  try {
    return parseLiquidDepositTransactionInner(tx, wallet, provider, signature);
  } catch {
    return null;
  }
}

function parseLiquidDepositTransactionInner(
  tx: VersionedTransactionResponse | null | undefined,
  wallet: string,
  provider: LiquidStakingProviderId,
  signature: string
): LiquidDeposit | null {
  if (!tx?.meta || tx.meta.err != null) return null;
  const config = PROVIDER_CONFIG[provider];
  if (!config) return null;

  const accountKeys = extractAccountKeys(tx);
  const acceptedPrograms =
    provider === "marinade"
      ? [config.programId, MARINADE_ALLOWLIST.referralProgramId]
      : [config.programId];
  if (!acceptedPrograms.some((id) => accountKeys.includes(id))) return null;
  if (!accountKeys.includes(config.mint)) return null;

  const walletIndex = accountKeys.indexOf(wallet);
  if (walletIndex < 0) return null;

  const preToken = readTokenBalances(tx.meta.preTokenBalances);
  const postToken = readTokenBalances(tx.meta.postTokenBalances);

  const walletMintRows = (rows: TokenBalance[]) =>
    rows.filter((r) => r.owner === wallet && r.mint === config.mint);
  const zero = BigInt(0);
  const preAmount = walletMintRows(preToken).reduce((sum, r) => sum + r.amount, zero);
  const postAmount = walletMintRows(postToken).reduce((sum, r) => sum + r.amount, zero);
  const tokenDelta = postAmount - preAmount;
  if (tokenDelta <= zero) return null;

  const preBalances = tx.meta.preBalances ?? [];
  const postBalances = tx.meta.postBalances ?? [];
  const walletDelta = (postBalances[walletIndex] ?? 0) - (preBalances[walletIndex] ?? 0);
  if (walletDelta >= 0) return null; // wallet did not pay SOL

  // A first deposit also creates the wallet's associated token account. That
  // rent is paid by the wallet but is NOT part of the amount staked, so remove
  // it. On later deposits the account already exists and the delta is zero.
  let newAtaRent = 0;
  const walletAtaRows = walletMintRows(postToken);
  for (const row of walletAtaRows) {
    if (row.accountIndex < 0) continue;
    const delta = (postBalances[row.accountIndex] ?? 0) - (preBalances[row.accountIndex] ?? 0);
    if (delta > 0) newAtaRent += delta;
  }

  // Deposits made after the platform fee was introduced also contain a SOL
  // transfer to the disclosed treasury / buyback wallets. That money is NOT
  // staked, so it must not inflate the deposit basis used by the growth chart.
  // Older deposits never mention these addresses, so their value is zero.
  let platformFeeLamports = 0;
  const revenue = getLiquidStakingRevenueConfig();
  const feeWallets = new Set([revenue.treasuryAddress, revenue.buybackAddress]);
  if (revenue.enabled) {
    for (const address of feeWallets) {
      const idx = accountKeys.indexOf(address);
      if (idx < 0 || idx === walletIndex) continue;
      const delta = (postBalances[idx] ?? 0) - (preBalances[idx] ?? 0);
      if (delta > 0) platformFeeLamports += delta;
    }
  }

  // A user referral is paid from the SAME fee, directly to the referrer named
  // in the public memo. That SOL is not staked either, so exclude it from the
  // basis. Older deposits carry no memo and contribute zero.
  let referralLamports = 0;
  const memoReferrer = findReferrerInTx(tx, accountKeys);
  if (memoReferrer && memoReferrer !== wallet && !feeWallets.has(memoReferrer)) {
    const idx = accountKeys.indexOf(memoReferrer);
    if (idx >= 0 && idx !== walletIndex) {
      const delta = (postBalances[idx] ?? 0) - (preBalances[idx] ?? 0);
      if (delta > 0) referralLamports += delta;
    }
  }

  const fee = tx.meta.fee ?? 0;
  const depositedLamports =
    -walletDelta - fee - newAtaRent - platformFeeLamports - referralLamports;
  if (!Number.isFinite(depositedLamports) || depositedLamports < MIN_DEPOSIT_LAMPORTS) {
    return null;
  }

  const tokensReceived = Number(tokenDelta) / 10 ** TOKEN_DECIMALS;
  if (!Number.isFinite(tokensReceived) || tokensReceived <= 0) return null;

  return {
    provider,
    signature,
    slot: tx.slot ?? 0,
    blockTimeMs: (tx.blockTime ?? 0) * 1000,
    depositedSol: depositedLamports / LAMPORTS_PER_SOL,
    tokensReceived,
    mint: config.mint,
  };
}

interface CacheEntry {
  at: number;
  deposits: LiquidDeposit[];
}
const cache = new Map<string, CacheEntry>();

/** Clear the in-memory history cache (tests / manual refresh). */
export function clearDepositHistoryCache(): void {
  cache.clear();
}

/**
 * All verified liquid deposits for a wallet on one network, newest first.
 * Both providers are read in one pass so every consumer shares one result.
 */
export async function fetchLiquidDeposits(params: {
  wallet: string;
  network?: "mainnet-beta" | "devnet";
  force?: boolean;
}): Promise<LiquidDeposit[]> {
  const network = params.network === "devnet" ? "devnet" : "mainnet-beta";
  // Devnet has no meaningful, stable history to reconstruct; keep the read
  // mainnet-only where the real deposits live.
  if (network !== "mainnet-beta") return [];

  const wallet = new PublicKey(params.wallet).toBase58();
  const cacheKey = `${network}:${wallet}`;
  const cached = cache.get(cacheKey);
  if (!params.force && cached && Date.now() - cached.at < CACHE_TTL_MS) {
    return cached.deposits;
  }

  const connection = getServerConnection();
  const walletPk = new PublicKey(wallet);
  const signatures = await connection.getSignaturesForAddress(walletPk, {
    limit: SIGNATURE_LIMIT,
  });

  const deposits: LiquidDeposit[] = [];
  for (let i = 0; i < signatures.length; i += BATCH_SIZE) {
    const batch = signatures.slice(i, i + BATCH_SIZE);
    const results = await Promise.all(
      batch.map(async (entry) => {
        try {
          return await connection.getTransaction(entry.signature, {
            commitment: "confirmed",
            maxSupportedTransactionVersion: 0,
          });
        } catch {
          return null; // one bad/unavailable tx never drops the whole history
        }
      })
    );
    results.forEach((tx, idx) => {
      const signature = batch[idx].signature;
      // A transaction can only be a deposit for the provider whose program and
      // mint it touched. Parse as both; at most one can match.
      for (const provider of ["marinade", "jito"] as const) {
        const deposit = parseLiquidDepositTransaction(tx, wallet, provider, signature);
        if (deposit) deposits.push(deposit);
      }
    });
  }

  deposits.sort((a, b) => b.blockTimeMs - a.blockTimeMs);
  cache.set(cacheKey, { at: Date.now(), deposits });
  return deposits;
}
