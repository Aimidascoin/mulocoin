# Security Review Scope & Threat Model

**Target:** MuloCoin Dashboard — Next.js 16 web application for $MULO on Solana mainnet-beta
**Prepared:** 2026-11-29
**Purpose:** A fixed-scope, fixed-fee application security review. This is **not** a Solana
protocol audit and **not** an audit of pump.fun, Marinade, Jito or Jupiter. It is a review of
the transaction-building, authorization and fee-handling code this repository controls.

---

## 1. What is actually at stake

| Asset | Where it lives | Impact if compromised |
|---|---|---|
| User SOL / tokens | User's own wallet; app never holds keys | Direct loss to users via a malicious or wrong instruction |
| Fee destination config | `NEXT_PUBLIC_LIQUID_STAKING_*` env vars, `src/lib/liquid-staking/revenue-config.ts` | Fees silently redirected to an attacker wallet |
| Creator/admin authority | `CREATOR_WALLET`, `ADMIN_CHALLENGE_SECRET`, SIWS challenge | Unauthorized read of admin endpoints or payout submission |
| Reward ledger integrity | `src/lib/rewards/store.ts` | Points inflation, double redemption, wrong payout |
| Honesty of displayed data | `src/services/*`, availability guards | Users misled into a bad trade/stake decision |

**Trust boundaries**

1. Browser ↔ public API (untrusted JSON; no client value is trusted for amounts, addresses or network).
2. API ↔ Solana RPC / Jupiter / pumpapi (external data may be stale, partial or unavailable).
3. Admin browser ↔ admin API (authorized by wallet signature, not by session).
4. Server ↔ history/reward store (JSON/Upstash adapter behind an interface).

The core guarantee to verify: **the server never holds a private key and the wallet is the only
signer**, yet the server must still be able to refuse an unsafe operation.

---

## 2. In-scope components

| # | Component | Files | Review question |
|---|---|---|---|
| 1 | Native delegation prepare | `app/api/staking/delegate/prepare/route.ts`, `src/services/staking/delegate-prepare.ts`, `src/lib/staking/delegation.ts`, `src/lib/staking/delegate-request.ts` | Can a caller obtain a transaction that delegates to an unverified validator, reuses an existing stake account, or targets a wrong wallet/network? Is any private key exposed? |
| 2 | Validator eligibility policy | `src/lib/intelligence/eligibility.ts`, `src/services/validator-intelligence/data-source.ts`, `app/api/ai/eligibility/route.ts` | Can stale, wrong-cluster, delinquent or non-vote accounts pass? Is the freshness check bypassable? |
| 3 | Liquid deposit fee instructions | `src/lib/liquid-staking/platform-fee.ts`, `src/lib/liquid-staking/referral.ts`, `src/lib/liquid-staking/revenue-config.ts`, both provider adapters, `app/api/liquid-staking/deposit/prepare/route.ts` | Can a client choose the fee amount/destination? Can a `?ref=` value redirect funds? Does the fee ever get charged twice or on exits? |
| 4 | Admin authentication | `src/lib/security/admin-auth.ts`, `app/api/admin/*`, `app/api/ai/admin/route.ts`, `app/api/ai/cron/route.ts` | Can a nonce be replayed across instances? Is signature/address verification complete? Can cron/admin run anonymously? |
| 5 | Reward redemption | `app/api/rewards/redeem/{request,pending,prepare,submit,refund}/route.ts`, `src/lib/rewards/payout.ts` | Can a signed payout be substituted? Can a redemption be double-paid or paid to a wrong ATA? Are caps enforced server-side? |
| 6 | Edge rate limiting | `proxy.ts`, `src/lib/security/rate-limit.ts` | Can a caller evade limits with header spoofing, and do the limits break legitimate 3-second polling? |
| 7 | Secret handling | `src/lib/server-safe.ts`, all `src/services/*`, `.env.example` | Does any server-only value reach a client bundle or API response? |

---

## 3. Threat scenarios

| Threat | Current mitigation | Residual risk / question for reviewer |
|---|---|---|
| Caller POSTs an arbitrary vote account and gets a signed delegation | `/api/staking/delegate/prepare` re-reads the vote account, checks cluster, owner, epoch status, delinquency, commission and freshness; fails closed | Is the read-to-build window small enough? `getVoteAccounts()` and `getAccountInfo()` are two separate reads |
| Caller reuses a stake account they don't control | Server refuses if `getAccountInfo(stakePubkey)` is non-null; client generates the keypair | A race between the check and landing is possible; acceptable? |
| Fee redirected via client input | Fee amount and destinations come from server env; referrer is canonicalized and blocked addresses rejected | Env misconfiguration defaults to the creator wallet — verify the production values |
| Admin nonce replay | HMAC-signed stateless challenge, 5-min TTL, best-effort per-instance spent set | Explicitly best-effort across instances; a shared store is a known gap |
| Payout substitution | `submit` compares message hash, program IDs, decoded amount/destination/source/authority against the stored record | Review `messageHashOf` canonicalization and `decodeTransferInstruction` strictness |
| API abuse / RPC cost amplification | Proxy 120/60/30 req/min tiers with `Retry-After` | Per-instance in-memory store; not a global limit. Verify tiers don't throttle the 3s chart refresh |
| Data fabrication on RPC failure | Availability guards return "Unavailable", never zero; trading gate fails closed | Confirm no new endpoint reintroduces a plausible-looking fallback |
| Private key leakage | Only public keys cross the wire; `assertServerOnly()` guards server modules | Confirm the new staking service cannot be bundled into a client component |

---

## 4. Out of scope

- Solana protocol, stake program and Token-2022 program correctness.
- Security of pump.fun / pumpapi.io, Jupiter, Marinade, Jito, Helius or CoinGecko.
- Frontend CSS/XSS review beyond the transaction paths listed above (React escapes by default; no `dangerouslySetInnerHTML` in the reviewed flows).
- Wallet extension security (Phantom/Solflare).
- Legal/regulatory opinions. The public FAQ already discloses: no formal audit, anonymous team, non-custodial, not SEC/CFTC registered.

---

## 5. Reviewer checklist (deliverables)

1. Reproduce each in-scope flow with `npm test` (442+ unit tests) and the documented live checks in `BUILD_STATUS.md`.
2. Attempt to bypass the eligibility gate by calling `/api/staking/delegate/prepare` directly with a delinquent and a non-vote account. Expect 403.
3. Attempt fee/referral manipulation through `/api/liquid-staking/deposit/prepare` with a self-referrer and a blocked address. Expect no referral instruction.
4. Replay an admin nonce twice and across two server instances. Document the observed behavior.
5. Submit a payout with one byte changed in the signed transaction. Expect rejection by message hash.
6. Confirm no `NEXT_PUBLIC_` variable names appear in server-only secrets and no server-only module is imported by a `"use client"` file.
7. Produce a findings table with severity, reproduction steps and a recommended fix; distinguish "accepted risk" from "must fix".

---

## 6. Known accepted limitations (disclose, don't hide)

- No formal third-party audit has been completed as of this document.
- The rate-limit store is per-instance and in-memory; it resets on cold start.
- Admin nonce single-use is best-effort across serverless instances.
- The JSON history store is not a durable multi-instance database.
- The app displays honest "Data unavailable" states when upstream RPC data is missing; availability is therefore deliberately degraded rather than fabricated.
