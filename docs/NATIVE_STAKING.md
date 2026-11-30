# MuloCoin — Native Staking (Technical Reference)

**Status:** Preserved first-class feature. Do not break during liquid-staking work.

## Overview

Native staking lets a user select an individual Solana validator and delegate
SOL directly through the Solana staking program. SOLMINER discovers and scores
validators, then prepares the delegation transaction in the browser for the
user's wallet to sign. SOLMINER never holds keys or signs.

## Transaction construction

Built by `src/lib/staking/delegation.ts` → `buildDelegationTransaction`:

1. `StakeProgram.createAccount` — SystemProgram create account + StakeProgram
   initialize. Produces 2 instructions. Funds the new stake account with
   `amountLamports + rentExemptLamports`.
2. `StakeProgram.delegate` — delegates the stake account to the chosen vote
   account. Produces 1 instruction.

Total: 3 instructions. The builder returns an **unsigned** transaction with
no `feePayer` and no `recentBlockhash`; the caller (UI) sets both, then the
stake account partially signs and the wallet signs + broadcasts.

Authorities: `staker` and `withdrawer` are both set to the user's wallet, so the
user retains full control.

## Constraints (protocol-enforced)

- **Minimum delegation: 1 SOL** (SIMD-0490, active on mainnet). Smaller
  amounts fail on-chain with `StakeError::InsufficientDelegation` (Custom:12).
  The UI reads the live value via `getStakeMinimumDelegation()` with a 1 SOL
  fallback and blocks submission below it.
- **Rent-exempt reserve:** `StakeProgram.space` rent exemption (~0.00166624 SOL)
  plus transaction fees. UI reserve constant `STAKE_RENT_RESERVE_SOL` (0.00228288)
  is larger than the exemption to leave headroom.
- **Activation:** a new delegation does not earn in the epoch it is created;
  it becomes active at the next epoch boundary.
- **Withdrawal:** two-step — deactivate (1–2 epoch cooldown, stops earning),
  then withdraw (principal + rewards − rent reserve). Rent reserve returns on
  close.

## Wallet signing

`useWallet().sendTransaction(tx, connection, { signers: [stakeAccount] })`.
The adapter partially signs with the stake account, then the wallet signs as
fee payer, then broadcasts. SOLMINER never touches the private key.

## Backend gate

Before building, the UI POSTs to `/api/ai/eligibility` with
`{ votePubkey, expectedVotePubkey }`. The backend re-reads the vote account on
mainnet and fails closed on any missing fact. On failure the flow aborts — no
substitution, no alternate validator.

## APIs

- `GET /api/ai/validators` — top validators (RPC + Stakewiz).
- `GET /api/ai/recommendation?profile=...` — AI recommendation (primary + alternatives).
- `POST /api/ai/eligibility` — mainnet vote-account verification (mandatory gate).
- `GET /api/ai/rewards` — reward estimates.
- `GET /api/wallet/[address]` — balance snapshot (read-only).

## Data sources

- Solana mainnet RPC (`NEXT_PUBLIC_SOLANA_RPC_URL` / Helius / public fallback).
- Stakewiz (best-effort enrichment: uptime, skip rate, APY, jito, mev).
- AI scoring engine (`src/lib/intelligence/`) — deterministic, versioned
  `SOLMINER-SCORE-1.0`, no LLM dependency.

## Tests

- `src/lib/staking/delegation.test.ts` — builder contract.
- `src/lib/staking/native-staking.regression.test.ts` — native staking regression suite (Stage 1).
- `src/lib/intelligence/eligibility.test.ts` — eligibility policy.
- `src/services/validator-intelligence/delegation.integration.test.ts` — gated mainnet simulation (`RUN_LIVE_TESTS=1`).

## Preservation rules

1. Do not remove or replace native staking with liquid staking.
2. Do not disable validator discovery/comparison.
3. Do not remove wallet integrations or transaction preparation.
4. Do not break `/api/ai/*` without a documented migration.
5. Re-run the native regression suite after every significant integration change.
6. Liquid staking lives in separate modules (`src/services/liquid-staking/`,
   `src/lib/liquid-staking/`, `/api/liquid-staking/*`) and is gated by a feature
   flag. It never mixes into the native delegation builder or `/api/ai/*`.

## Known limitations

- No server-side transaction builder (client builds; backend verifies).
- Persistence is `/tmp` JSON (per-instance on Vercel) — not durable.
- Monitoring cadence is daily (Vercel Hobby).
- Withdrawal (deactivate + withdraw) UI/API is not yet implemented.
- Positions view shows pubkey, lamports, voter only — no principal/current split.
