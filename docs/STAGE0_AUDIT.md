# MuloCoin — Stage 0: Complete Repository Audit (SOLMINER engine)

**Date:** 2026-11-16
**Repository:** `C:\Users\mulon\Documents\Desktop\MULOCOIN` (local `master`, no remote configured)
**Audit scope:** Full repository, with emphasis on existing native staking and readiness for a dual-pathway (native + liquid) staking platform.

This document is the Stage 0 deliverable required by the SOLMINER dual-pathway master prompt. No production code was changed to produce it.

---

## 1. Repository Architecture Assessment

### 1.1 Tech stack
- **Framework:** Next.js 16.3.4 (App Router), React 19.2.8
- **Language:** TypeScript (strict)
- **Styling:** Tailwind CSS 4 (`@tailwindcss/postcss`)
- **State:** React Context + hooks only (no Redux/Zustand). Contexts: `PriceProvider`, `WalletConnectionProvider`.
- **Solana:** `@solana/web3.js 1.99.0`, `@solana/spl-token 0.4.15`, wallet adapters (base/phantom/solflare/react, wallet-standard).
- **Other:** Meteora DBC SDK, resvg, lightweight-charts.
- **Testing:** Vitest 5 + Vite 8 (node env, `src/**/*.test.ts`, `@` → `./src`).
- **Lint/build/deploy:** ESLint 9 + eslint-config-next; Vercel (Hobby cron).

### 1.2 Top-level layout
`app/` (pages + 62 API routes), `src/` (components/services/lib/hooks/context/types), `public/`, `scripts/`, `docs/`, `android-app/`, `gallery/`, `teas/`, plus `.next/`, `.vercel/`, `node_modules/`.

### 1.3 API surface
62 routes. Staking-relevant: `/api/ai/*` (recommendation, validators, eligibility, rewards, history, monitor, admin, cron), `/api/market`, `/api/wallet/[address]`, `/api/trade/*`. No liquid-staking endpoints exist yet.

### 1.4 Pages
24 routes including `/staking`. No `/staking/liquid` or comparison page yet.

### 1.5 Persistence
- No SQL database.
- Validator intelligence: JSON file at `/tmp/solminer-intelligence.json` (override `SOLMINER_INTELLIGENCE_STORE`), in-memory cache, serialized write queue.
- Rewards ledger: Upstash Redis REST (optional).
- All secrets via env vars (see §9 of the prior audit).

### 1.6 Deployment
- Vercel project `mulocoin-dashboard`, alias `https://www.mulocoin.online`.
- `vercel.json`: one cron `0 0 * * *` → `/api/ai/cron` (needs `CRON_SECRET`).
- `next.config.ts`: `serverExternalPackages: ["@resvg/resvg-js"]`, `images.unoptimized`, global `no-store` cache headers.

---

## 2. Existing Native Staking — Actual Implementation

**Important discrepancy vs. the master prompt's assumptions:** the prompt lists `PublicKey.createWithSeed`, `SystemProgram.createAccountWithSeed`, `StakeProgram.initialize` as known details. The actual codebase does **not** use those. It uses `StakeProgram.createAccount` (which internally performs SystemProgram create + StakeProgram initialize) with a freshly generated stake keypair. This is simpler and is the canonical web3.js pattern. No change is required, but the discrepancy is recorded so future work does not chase non-existent code.

### 2.1 Core files
- `src/lib/staking/delegation.ts` — `buildDelegationTransaction`, `solToLamports`, `lamportsToSol`, `isBelowMinimumDelegation`, constants `STAKE_RENT_RESERVE_SOL` (0.00228288), `DEFAULT_MIN_DELEGATION_SOL` (1).
- `src/lib/staking/delegation.test.ts` — unit tests for the builder.
- `src/components/staking/StakingPageClient.tsx` — validator list (top 5 by stake), amount input (SOL), min-delegation guard, eligibility gate, delegation submission, positions view.
- `src/components/intelligence/ValidatorIntelligencePanel.tsx` — AI recommendation UI on `/staking`.
- `src/lib/intelligence/*` — scoring, ranking, rewards, eligibility, alerts, types.
- `src/services/validator-intelligence/*` — data-source (RPC + Stakewiz), recommendation, monitoring, history-store.
- `app/api/ai/*` — validators, recommendation, eligibility, rewards, history, monitor, admin, cron.
- `app/staking/page.tsx` — page shell + SEO metadata.

### 2.2 Transaction construction (actual)
`StakeProgram.createAccount({ fromPubkey, stakePubkey, authorized: {staker, withdrawer}, lamports: amount + rentExempt })` → SystemProgram create + StakeProgram initialize (2 instructions), then `StakeProgram.delegate({ stakePubkey, authorizedPubkey, votePubkey })` (1 instruction). Fee payer + recent blockhash set client-side; stake account partially signs; wallet signs and broadcasts. Backend re-verifies the vote account via `/api/ai/eligibility` before building. Minimum delegation enforced client-side from `getStakeMinimumDelegation()` (fallback 1 SOL, SIMD-0490).

### 2.3 Wallet integration
- `WalletProviders.tsx`: ConnectionProvider (RPC_URL from `NEXT_PUBLIC_SOLANA_RPC_URL` or public mainnet), WalletProvider with Phantom + Solflare + standard wallet adapters, `autoConnect`, WalletModal.
- `WalletModal.tsx`: detected/undetected wallet rows, mobile deep-links, handoff guard, friendly error mapping, 25s connection wait, success toast "Wallet connected".

### 2.4 Validator data
- RPC `getVoteAccounts()` (top by stake) + Stakewiz enrichment (uptime, skip rate, APY, jito, mev).
- AI engine scores 700 validators, 662 eligible; top score 94.2/100 (MEDIUM risk).

### 2.5 No liquid staking exists
No JitoSOL/mSOL/SPL token handling, no provider SDK, no liquid staking routes, no liquid position tracking. `@solana/spl-token` is a dependency but used elsewhere (MUVA). This is greenfield work.

---

## 3. Native Staking Preservation Plan

1. **Do not modify** `src/lib/staking/delegation.ts`, `StakingPageClient.tsx` delegation path, `/api/ai/eligibility`, or the AI validator pipeline during liquid-staking work except through additive, non-breaking changes.
2. **Regression tests first (Stage 1):** add a native staking regression suite covering wallet connection, validator discovery/selection, votePubkey validation, amount calc, USD conversion, stake account creation, initialization, delegation instructions, wallet signing, submission, confirmation, stake account verification, reward monitoring. Re-run after every significant integration change.
3. **Feature flags:** gate liquid staking behind a flag (e.g. `NEXT_PUBLIC_LIQUID_STAKING_ENABLED`) so native staking remains the default and liquid can be disabled independently.
4. **Separate services:** liquid staking lives in its own module tree (`src/services/liquid-staking/`, `src/lib/liquid-staking/`) and API namespace (`/api/liquid-staking/*`), never mixed into `/api/ai/*` or the native delegation builder.
5. **Shared infra reuse:** prices (PriceProvider), RPC (solana/server), wallet (WalletProviders), formatting — reuse, don't duplicate.
6. **No breaking DB changes:** the JSON store and Upstash ledger keep their schemas; liquid positions stored in a new, additive store (or a new table/key namespace).
7. **Rollback:** each stage deployable independently; native staking must pass its regression suite before any liquid-staking deploy.

---

## 4. Existing Test Results (Stage 0 baseline)

- `npm run test`: **292 passed / 5 skipped** (live-gated: `delegation.integration.test.ts`, `live.integration.test.ts` require `RUN_LIVE_TESTS=1`).
- `npx tsc --noEmit`: clean.
- `npm run lint`: clean.
- `npm run build`: clean.
- Live mainnet verification: 700 validators analysed, 662 eligible; top score 94.2; real vote account verified eligible; bogus address rejected; delegation simulated at 1 SOL (success) and bogus vote account (fail).

Full native-staking regression suite (Stage 1) is **not yet built** — required before liquid staking implementation.

---

## 5. JitoSOL vs mSOL — Technical Comparison Plan (Stage 2)

No provider has been selected. The comparison must be documented, not assumed. Plan:

| Dimension | JitoSOL (Jito) | mSOL (Marinade) |
|---|---|---|
| Official docs | https://www.jito.network/docs/jitosol/ | https://docs.marinade.finance/ |
| Maturity / audits | To verify | To verify |
| Program ID (mainnet) | To verify from docs | To verify from docs |
| Token mint (mainnet) | To verify from docs | To verify from docs |
| SDK / tx interface | To verify | To verify |
| Deposit minimum | To verify (incl. $5 feasibility) | To verify (incl. $5 feasibility) |
| Protocol fees | To verify | To verify |
| Exchange rate source | To verify | To verify |
| Unstake methods | To verify (instant/delayed) | To verify (instant/delayed) |
| Token liquidity | To verify | To verify |
| Devnet support | To verify | To verify |
| Small-deposit economics | To verify ($5 test) | To verify ($5 test) |

**Selection criteria (from master prompt):** reliable technical integration, strong security history/transparency, suitable small-deposit economics, reliable exchange-rate data, adequate token liquidity, transparent fees, supported wallet transactions, good docs, maintainable SDK/interface.

**Rule:** Do not enable a provider until program addresses, token mint and transaction methods are independently verified. Build the adapter interface so a second provider can be added without rewriting the app. Start with ONE provider.

**Deliverable:** `docs/PROVIDER_COMPARISON.md` with verified data + $5 feasibility calc + selection justification. (Not started.)

---

## 6. Proposed Liquid Staking Architecture

Conceptual structure (adapt to repo conventions):

```
src/services/liquid-staking/
  providers/
    jito/   (or marinade/)
      adapter.ts   # implements LiquidStakingProvider
      types.ts
    marinade/
  adapters/       # shared provider interface
  services/       # deposit/exit/position services
  validators/     # address/mint/program allowlists
  types/
  tests/
src/lib/liquid-staking/
  calculations.ts # min deposit, fees, token output, SOL-equivalent
  comparison.ts   # recommendation engine inputs
app/api/liquid-staking/
  provider/route.ts
  quote/route.ts
  deposit/prepare/route.ts
  deposit/verify/route.ts
  position/route.ts
  exit/quote/route.ts
  exit/prepare/route.ts
  exit/verify/route.ts
```

Common provider interface (conceptual):
`getProviderInfo`, `getProviderStatus`, `getMinimumDeposit`, `getExchangeRate`, `getEstimatedTokenOutput`, `getDepositInstructions`, `verifyDepositTransaction`, `getUserPosition`, `getUnstakeQuote`, `getExitInstructions`, `verifyExitTransaction`.

Key rules:
- Backend never trusts client-supplied exchange rate or token output.
- Official program ID + token mint allowlists; verify independently.
- Transaction simulation where supported; slippage protection.
- Disable deposits if reliable exchange-rate data unavailable (never show stale as live).
- Recommendation engine compares native vs liquid using verified data; explains why; never auto-signs.

Shared frontend:
- `Staking Options` page (`/staking` or new `/staking/options`) with two cards: Native Validator Staking vs Liquid Staking.
- Investment selector: $5, $10, $20, $50, $100, $250, $500, $1,000, Custom.
- Dynamic minimum calculation per pathway.
- Unified dashboard: native positions + liquid positions, SOL-equivalent, rewards separated from SOL price movement.
- Education centre + risk disclosure.

---

## 7. Known Limitations (carried forward)

1. Persistence non-durable (`/tmp` JSON). Needs DB adapter for production history.
2. Monitoring cadence daily (Vercel Hobby).
3. No server-side staking transaction (client builds; backend verifies).
4. Stakewiz enrichment best-effort.
5. No LLM dependency (deterministic templates).
6. Recommendation outcome tracking recorded, not scored.
7. Native staking regression suite not yet built (Stage 1).
8. No liquid staking provider integrated yet (Stage 2+).

---

## 8. Next Action

**Stage 0 complete.** Recommended next steps (in order, per master prompt):

1. **Stage 1 — Native Staking Protection:** build the native staking regression suite + document transaction construction + baseline report. Do not touch liquid staking until this passes.
2. **Stage 2 — Provider Research:** JitoSOL vs mSOL comparison with verified docs, $5 feasibility, selection justification → `docs/PROVIDER_COMPARISON.md`.
3. **Stage 3+** only after Stage 1 and 2 are documented and approved.

**Open decisions requiring your input before proceeding:**
- Confirm scope: full dual-pathway build, or stop after Stage 1/2 audit + plan?
- Confirm provider comparison should include both JitoSOL and mSOL (master prompt says start with ONE; I recommend we research both, then select one).
- Confirm whether to add a durable DB adapter now or defer (affects liquid position persistence).

Reply with approval to proceed to Stage 1, or specify adjustments.
