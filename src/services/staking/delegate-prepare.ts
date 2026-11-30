/**
 * Server-side native delegation preparation.
 *
 * The eligibility gate, the cluster facts and the transaction instructions are
 * all built here — a caller who bypasses the UI can no longer construct a
 * delegation against an unverified validator. The wallet remains the only
 * signer: the server sees only public keys and returns an unsigned transaction.
 */

import { PublicKey, StakeProgram, Transaction } from "@solana/web3.js";
import { assertServerOnly } from "@/lib/server-safe";
import type { EligibilityResult } from "@/lib/intelligence/types";
import type { ValidatedDelegateRequest } from "@/lib/staking/delegate-request";
import {
  DEFAULT_MIN_DELEGATION_SOL,
  buildDelegationInstructions,
  solToLamports,
} from "@/lib/staking/delegation";
import { getServerConnection } from "@/services/solana/server";
import { verifyValidatorEligibility } from "@/services/validator-intelligence/recommendation-service";

assertServerOnly();

export class DelegatePrepareError extends Error {
  constructor(
    message: string,
    public readonly status: number
  ) {
    super(message);
    this.name = "DelegatePrepareError";
  }
}

export interface PreparedDelegation {
  /** Base64 unsigned legacy transaction. Still needs the stake key + wallet. */
  transaction: string;
  blockhash: string;
  lastValidBlockHeight: number;
  amountLamports: number;
  rentExemptLamports: number;
  minimumDelegationLamports: number;
  votePubkey: string;
  stakeAccountPubkey: string;
  wallet: string;
  /** Fresh verification performed while building this transaction. */
  eligibility: EligibilityResult;
}

export async function prepareNativeDelegation(
  request: ValidatedDelegateRequest
): Promise<PreparedDelegation> {
  const connection = getServerConnection();

  // 1. Re-verify mainnet eligibility at the moment of preparation. This is a
  //    fresh single-account read, never a cached recommendation.
  const eligibility = await verifyValidatorEligibility(
    request.votePubkey,
    request.votePubkey
  );
  if (!eligibility.verified) {
    throw new DelegatePrepareError(
      eligibility.reason ?? "Validator failed mainnet eligibility verification.",
      403
    );
  }

  const wallet = new PublicKey(request.wallet);
  const votePubkey = new PublicKey(request.votePubkey);
  const stakePubkey = new PublicKey(request.stakeAccountPubkey);

  // 2. Read cluster facts and refuse to reuse an existing account.
  const [stakeAccountInfo, rentExemptLamports, minimumDelegation, latestBlockhash] =
    await Promise.all([
      connection.getAccountInfo(stakePubkey),
      connection.getMinimumBalanceForRentExemption(StakeProgram.space),
      connection
        .getStakeMinimumDelegation({ commitment: "confirmed" })
        .then(({ value }) => Number(value))
        .catch(() => solToLamports(DEFAULT_MIN_DELEGATION_SOL)),
      connection.getLatestBlockhash("confirmed"),
    ]);

  if (stakeAccountInfo) {
    throw new DelegatePrepareError(
      "The stake account already exists on chain. Generate a new one.",
      409
    );
  }
  if (!Number.isFinite(rentExemptLamports) || rentExemptLamports < 0) {
    throw new DelegatePrepareError("Could not read the rent reserve from mainnet.", 503);
  }
  if (!Number.isFinite(minimumDelegation) || minimumDelegation <= 0) {
    throw new DelegatePrepareError("Could not read the protocol minimum from mainnet.", 503);
  }
  if (request.amountLamports < minimumDelegation) {
    throw new DelegatePrepareError(
      `Stake amount is below the live protocol minimum (${minimumDelegation} lamports).`,
      400
    );
  }

  // 3. Build the exact instructions the UI used to build in the browser.
  const transaction = new Transaction();
  transaction.add(
    ...buildDelegationInstructions({
      fromPubkey: wallet,
      stakePubkey,
      votePubkey,
      amountLamports: request.amountLamports,
      rentExemptLamports,
    })
  );
  transaction.feePayer = wallet;
  transaction.recentBlockhash = latestBlockhash.blockhash;

  const serialized = transaction
    .serialize({ requireAllSignatures: false, verifySignatures: false })
    .toString("base64");

  return {
    transaction: serialized,
    blockhash: latestBlockhash.blockhash,
    lastValidBlockHeight: latestBlockhash.lastValidBlockHeight,
    amountLamports: request.amountLamports,
    rentExemptLamports,
    minimumDelegationLamports: minimumDelegation,
    votePubkey: request.votePubkey,
    stakeAccountPubkey: request.stakeAccountPubkey,
    wallet: request.wallet,
    eligibility,
  };
}
