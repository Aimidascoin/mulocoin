import {
  Keypair,
  PublicKey,
  StakeProgram,
  Transaction,
  type TransactionInstruction,
} from "@solana/web3.js";

/**
 * Rent-exempt reserve held back on top of the stake amount. Covers the stake
 * account's rent exemption (`StakeProgram.space`) plus a little headroom for
 * the transaction fee.
 */
export const STAKE_RENT_RESERVE_SOL = 0.00228288;

/**
 * Fallback protocol minimum delegation. Mainnet requires 1 SOL today
 * (SIMD-0490 `stake_raise_minimum_delegation_to_1_sol`); the staking console
 * reads the live value from `getStakeMinimumDelegation()` and only uses this
 * when the RPC cannot answer.
 */
export const DEFAULT_MIN_DELEGATION_SOL = 1;

export function solToLamports(sol: number): number {
  return Math.round(sol * 1_000_000_000);
}

export function lamportsToSol(lamports: number): number {
  return lamports / 1_000_000_000;
}

/** True when the stake is below what the cluster will accept. */
export function isBelowMinimumDelegation(
  amountLamports: number,
  minimumLamports: number
): boolean {
  return amountLamports < minimumLamports;
}

export interface DelegationParams {
  /** Wallet paying for the stake account and the fee. */
  fromPubkey: PublicKey;
  /** Validator vote account the stake is delegated to. */
  votePubkey: PublicKey;
  /** Amount delegated, excluding rent. */
  amountLamports: number;
  /** Rent exemption for `StakeProgram.space`, from the cluster. */
  rentExemptLamports: number;
  /** Optional pre-generated stake keypair (useful for deterministic tests). */
  stakeAccount?: Keypair;
}

export interface DelegationTransaction {
  /** Unsigned legacy transaction; the caller adds fee payer + blockhash. */
  transaction: Transaction;
  /** New stake account that must sign the transaction. */
  stakeAccount: Keypair;
}

export interface DelegationInstructionParams {
  /** Wallet paying for the stake account and the fee. */
  fromPubkey: PublicKey;
  /** New stake account. The caller keeps its keypair; the server only sees the pubkey. */
  stakePubkey: PublicKey;
  /** Validator vote account the stake is delegated to. */
  votePubkey: PublicKey;
  /** Amount delegated, excluding rent. */
  amountLamports: number;
  /** Rent exemption for `StakeProgram.space`, from the cluster. */
  rentExemptLamports: number;
}

/**
 * The exact instructions used to create and delegate a native stake account.
 *
 * Pure and keypair-free: the server-side prepare endpoint uses this with a
 * client-generated stake pubkey, so no private key ever reaches the server.
 * The client-side builder reuses it for its regression tests.
 */
export function buildDelegationInstructions({
  fromPubkey,
  stakePubkey,
  votePubkey,
  amountLamports,
  rentExemptLamports,
}: DelegationInstructionParams): TransactionInstruction[] {
  if (!Number.isFinite(amountLamports) || amountLamports <= 0) {
    throw new Error("Stake amount must be greater than zero.");
  }
  if (!Number.isFinite(rentExemptLamports) || rentExemptLamports < 0) {
    throw new Error("Rent-exempt reserve must not be negative.");
  }

  const createTransaction = StakeProgram.createAccount({
    fromPubkey,
    stakePubkey,
    authorized: { staker: fromPubkey, withdrawer: fromPubkey },
    lamports: amountLamports + rentExemptLamports,
  });
  const delegateTransaction = StakeProgram.delegate({
    stakePubkey,
    authorizedPubkey: fromPubkey,
    votePubkey,
  });

  return [
    ...createTransaction.instructions,
    ...delegateTransaction.instructions,
  ];
}

/**
 * Build the exact transaction the staking console sends: create and initialize
 * a stake account owned by the wallet, then delegate it to a vote account.
 *
 * Kept dependency-free and pure so the same function can be exercised against
 * a live cluster without rebuilding the transaction by hand.
 */
export function buildDelegationTransaction({
  fromPubkey,
  votePubkey,
  amountLamports,
  rentExemptLamports,
  stakeAccount: providedStakeAccount,
}: DelegationParams): DelegationTransaction {
  const stakeAccount = providedStakeAccount ?? Keypair.generate();

  const transaction = new Transaction();
  transaction.add(
    ...buildDelegationInstructions({
      fromPubkey,
      stakePubkey: stakeAccount.publicKey,
      votePubkey,
      amountLamports,
      rentExemptLamports,
    })
  );

  return { transaction, stakeAccount };
}

/**
 * Build a deactivate transaction for an existing native stake account.
 * After deactivation, the stake becomes withdrawable after 1-2 epochs.
 */
export function buildDeactivateTransaction(params: {
  stakePubkey: PublicKey;
  authorizedPubkey: PublicKey;
}): Transaction {
  return StakeProgram.deactivate({
    stakePubkey: params.stakePubkey,
    authorizedPubkey: params.authorizedPubkey,
  });
}

/**
 * Build a withdraw transaction for an inactive native stake account.
 */
export function buildWithdrawTransaction(params: {
  stakePubkey: PublicKey;
  authorizedPubkey: PublicKey;
  toPubkey: PublicKey;
  lamports: number;
}): Transaction {
  if (!Number.isFinite(params.lamports) || params.lamports <= 0) {
    throw new Error("Withdraw amount must be greater than zero.");
  }
  return StakeProgram.withdraw({
    stakePubkey: params.stakePubkey,
    authorizedPubkey: params.authorizedPubkey,
    toPubkey: params.toPubkey,
    lamports: params.lamports,
  });
}
