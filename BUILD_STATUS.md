# SOLMINER — Build Status

Last updated: 2026-11-17

**Project:** SOLMINER — Non-Custodial Solana Staking Discovery Platform.
**Current initiative:** Dual-pathway staking (native validator staking + liquid staking) per `docs/STAGE0_AUDIT.md`.

This file records what is actually implemented, what is partial, and what is
still missing. It is updated after every stage.

## Status legend

- **DONE** — implemented, wired and covered by tests or a live check.
- **PARTIAL** — implemented with a documented limitation.
- **PLANNED** — designed but not built.
- **NOT STARTED** — not yet begun.

## Stage summary (dual-pathway initiative)

| Stage | Area | Status | Notes |
|---|---|---|---|
| 0 | Complete repository audit | DONE | `docs/STAGE0_AUDIT.md`. Native staking preserved; liquid staking added later via dual-pathway design. |
| 1 | Native staking protection (regression tests) | DONE | `src/lib/staking/native-staking.regression.test.ts` (16 tests). Native transaction construction documented in `docs/NATIVE_STAKING.md`. Native functionality verified against actual code (discrepancy vs prompt assumptions recorded). |
| 2 | Provider research (JitoSOL vs mSOL) | DONE | `docs/PROVIDER_COMPARISON.md`. Recommended: Marinade (mSOL) first, JitoSOL second. Both integrated (Marinade shipped, JitoSOL shipped as provider #2). |
| 3 | Dual-pathway architecture | DONE | `src/services/liquid-staking/`, `src/lib/liquid-staking/types.ts`, feature flag `NEXT_PUBLIC_LIQUID_STAKING_ENABLED`, provider-tab UI on `/staking` (Marinade/mSOL + Jito/JitoSOL). Native path untouched. |
| 4 | Liquid staking backend (Marinade + Jito) | DONE | `src/services/liquid-staking/providers/marinade/adapter.ts` + `src/services/liquid-staking/providers/jito/adapter.ts` + service registry. API: `/api/liquid-staking/{provider,quote,deposit/prepare,deposit/verify,position,exit/quote}` — all accept `provider=marinade|jito`. |
| 5 | Liquid staking frontend | DONE | `src/components/liquid-staking/LiquidStakingPanel.tsx` wired into `/staking` Liquid tab. |
| 6 | Intelligent recommendation engine | DONE | `src/lib/liquid-staking/recommendation.ts` + `/api/liquid-staking/recommend`. Preference toggles + comparison card on `/staking`. |
| 7 | Unified dashboard | DONE (partial) | Combined positions summary card on `/staking` (native + liquid). Full `/portfolio` integration pending. |
| 8 | Exit & withdrawal | DONE (partial) | Liquid: instant + delayed unstake (prepare/quote/verify routes + panel UI). Native: deactivate + withdraw builders + per-position buttons. |
| 9 | Security & testing | DONE | `src/lib/liquid-staking/security.ts` + tests (allowlists, staleness). Security review: allowlisted addresses, no client-trusted rates, fail-closed. |
| 10 | Production readiness | DONE | Deployed `dpl_3hyhguBN8Bfmhi4qCJomXtvoMmU5`. All routes verified on production. |
| 11 | Documentation & handover | DONE | `docs/STAGE0_AUDIT.md`, `docs/NATIVE_STAKING.md`, `docs/PROVIDER_COMPARISON.md`, BUILD_STATUS.md. |
| 12 | JitoSOL second liquid provider | DONE | `src/services/liquid-staking/providers/jito/adapter.ts` + service registry. Provider selector (mSOL/JitoSOL) in liquid tab; quote/deposit/position/exit/verify wired to the selected provider. Recommendation returns multi-provider comparison (`liquidProviders`). Tests: JitoSOL comparison cases in `recommendation.test.ts`. |
| 13 | Live provider comparison + scored pick | DONE | `GET /api/liquid-staking/compare` reads both adapters' live on-chain rates and fees, then `src/lib/liquid-staking/provider-score.ts` scores them 0–100 (reward fee 45%, delayed exit 20%, instant exit 20%, liquidity 15%). Liquid tab renders a side-by-side provider table (rate ✓ live, fees, exit route, status, Select), a scored recommendation for the entered amount, SOL + USD presets, and a cross-provider "Liquid positions" list. Combined `/staking` summary now reads both mSOL and JitoSOL balances. 9 new scoring tests. |
| 14 | Projected earnings card | DONE | `src/lib/liquid-staking/earnings.ts` projects +SOL per day / week / month / year and the 30-day value from the live position, using the recommendation engine's net APY (static estimate, labelled as such). Rendered under the position card, plus a per-row `+X SOL/mo` in "Liquid positions". 8 new tests. |
| 15 | Growth bar charts (native vs mSOL vs JitoSOL) | DONE | `src/lib/staking/growth.ts` + `src/components/staking/GrowthBars.tsx`: vertical day / week / month / year bars per pathway, green for growth and red for decline (sign-preserving). Native uses the selected validator's commission-adjusted yield; mSOL/JitoSOL use their net APY. Bar heights use a square-root scale so the one-day bar stays visible; printed values are exact. Also added inside the liquid projected-earnings card. |
| 16 | Actual-position growth + withdrawal break-even | DONE | The growth card now charts the user's real holdings in SOL (native stake accounts, live mSOL/JitoSOL balances) instead of a per-1-SOL hypothetical. Deposit cost basis is stored per provider (`solminer:liquid:positions`), legacy single-slot records adopt only the sole funded provider, and partial exits shrink the basis. Each row shows invested → current, gain since deposit, the exit fee priced on that position, and the days of yield needed to cover it. Zero positions render an empty state. Cross-component `solminer:liquid-updated` event refreshes the card after deposit/exit. 5 new growth/sol-label tests, 8 record tests, 11 component tests. |
| 17 | In-app chart-accuracy agent + data-integrity alerts | DONE | A live auditor re-reads every chart data source independently every 3 seconds and grades demo mode, feed provenance, freshness, empty feeds, 3s refresh cadence and chart-vs-feed balance/close agreement. `ChartAuditCard` shows LIVE / DEGRADED / CRITICAL, each check, source and last verify; alerts fire once on state entry (toast + optional browser notification + localStorage history). The candle chart's random-walk demo path is removed and its refresh moved from 15s to 3s; `/staking` positions refresh every 3s. 15 pure evaluator/transition tests. |
| 18 | Percentage growth on the bars | DONE | `GrowthBars` gained a `both` label mode (default): each rising bar shows its percentage growth as the primary, colour-coded label with the exact SOL profit underneath, so the percentage is visible as the chart goes up. `sol` / `pct` single-label modes remain for callers that need them. Both `/staking` call sites now use the default. |
| 19 | Remove all simulation/demo data paths | DONE | Deleted `src/lib/demo.ts` and the `DEMO_MODE` switch; removed every demo branch from the data hooks, the market service, the trade panel and settings UI; narrowed the `source` unions so a `demo` provenance can no longer be represented; APIs now report `demoMode: false` (auditor contract preserved). Every figure is a real mainnet read. |

---

## Percentage labels + real-data-only — 2026-11-17

Status: DONE (components, hooks, APIs, tests, docs).

- Percentage growth: `GrowthBars` now defaults to a `both` label mode. Each bar carries its
  percentage growth as the primary colour-coded label (green up, red down) with the exact SOL
  profit on the position as a smaller line underneath, so the percentage is visible as the chart
  rises. The `sol` and `pct` modes remain available for single-value callers. Both `/staking`
  growth charts (native/liquid `GrowthRow` and the liquid projected-earnings card) use the default.
  `GrowthBars.test.tsx` verifies the percentage is a visible label, not just a tooltip.
- No simulations: `src/lib/demo.ts` (all demo figure factories) and the `DEMO_MODE` switch are
  deleted. Every demo branch was removed from `useBuybackVault`, `useBondingCurve`, `useAntiRug`,
  `useCreatorVault`, `useHolders`, `useWhaleAlerts`, `useTrustPack`, `useTokenMetadata`,
  `useSupply`, `useRecentTrades`, `fetchMarketData`, `TradePanel` and `SettingsPageClient`.
  The `source` unions in `src/types` no longer admit `"demo"`, and the Settings page now shows a
  static "Live · mainnet only" badge. `/api/config`, `/api/mulocoin/config` and `/api/chart-audit`
  report `demoMode: false`; the auditor's demo check is preserved as a defensive guard.
- `.env.example` and `README.md` no longer document `NEXT_PUBLIC_DEMO_MODE`.
- Gates: `tsc` clean, ESLint 0 errors, full suite green, `npm run build` clean.

---

## Live provider comparison — 2026-11-17

Status: DONE (API, scoring, UI, tests, docs). Deployed to production.

- API: `GET /api/liquid-staking/compare?network=mainnet-beta&amountSol=0.05` returns both
  providers with `score`, `breakdown`, `weights`, live `rateSolPerToken`, fees, `exitRoute`,
  `status`, plus `recommended`, `margin` and a human `headline`. Rates are read from each
  provider's on-chain stake-pool account (`totalLamports / poolTokenSupply`).
- Scoring: `src/lib/liquid-staking/provider-score.ts` — pure, testable, provider-agnostic.
  Weights: reward fee 45%, delayed exit 20%, instant exit 20%, liquidity 15%. Missing fields
  make a provider unavailable rather than silently scoring it.
- UI: `LiquidStakingPanel.tsx` now shows a comparison table (with "✓" live rates and instance
  `Select`), the scored recommendation line, SOL presets (0.05/0.1/0.5/1/5) beside the USD
  presets, an explicit protocol minimum, "Receipt-account rent" wording, and a "Liquid positions"
  list covering both providers.
- `/staking` summary card fetches both `provider=marinade` and `provider=jito` positions.
- Live check: Marinade 81.3/100 vs Jito 59.8/100 at 0.05 SOL (margin 21.5), real mainnet rates.

---

## Projected earnings card — 2026-11-17

Status: DONE (lib, tests, UI, docs). Deployed to production.

- Lib: `src/lib/liquid-staking/earnings.ts` — `projectEarnings({ solEquivalent, netApyPct })` splits the
  annual yield into day / week / month / year, plus position value after 30 days and after a year.
  Linear split, no compounding, rounded to 12 dp. `earningsUsd()` converts at the live SOL price and
  returns `null` when no usable price exists, so the UI never invents a USD number.
- APY source: `netApyPctForProvider()` reuses `compareLiquidProviders()` — the same net APY the
  recommendation engine shows (Jito 7.60% gross − 4% reward fee = 7.29%; Marinade 7.00% gross,
  0% fee, − 0.02% exit drag = 6.98%). It is a **static estimate, not a live APY feed**, and the card
  says so.
- UI: `LiquidStakingPanel.tsx` renders a "Projected earnings" card under the position card with
  +SOL/day · week · month · year (USD in brackets when a price is available) and "Value in 30 days".
  The cross-provider "Liquid positions" list now appends a per-row `+X SOL/mo`.
- Tests: `earnings.test.ts` (8 tests) — period split, bucket consistency, forward value, linear
  scaling, ineligible inputs (zero/negative/NaN balance or APY), USD conversion, missing price, and
  APY parity with the recommendation engine.
- Gates: `tsc` clean, ESLint 0 errors on changed files, full suite 343 passed / 12 skipped (41 files).

---

## Actual-position growth charts + withdrawal break-even — 2026-11-17

Status: DONE (lib, records, components, tests, UI). No new on-chain path; read-only
plus browser-local cost basis.

- The `/staking` growth card now charts **the position the user actually holds**, in SOL:
  native stake accounts (`positions` lamports), mSOL and JitoSOL (`solEquivalent` from the live
  exchange rate). Each row is day / week / month / year projected profit on that balance. A zero
  balance renders "No … position yet" instead of a per-1-SOL hypothetical.
- Cost basis: `profit-tracker.ts` writes per-provider records to `solminer:liquid:positions`
  (`{ initialSol, initialUsd, date, provider }`), so mSOL and JitoSOL no longer overwrite each
  other. Legacy records in `solminer:liquid:position` are adopted only through
  `resolveLiquidRecord()`, and only when exactly one provider holds a balance — otherwise the
  attribution is omitted rather than guessed. A full exit clears the record; a partial exit scales
  `initialSol` by the remaining token fraction.
- Withdrawal guidance: `exitCostSol(positionSol, feePct)` prices the provider's delayed exit fee on
  the actual position, and `breakEvenDays({ positionSol, netApyPct, costSol })` returns the days of
  yield needed to cover it. Rows print e.g. `Exit fee 0.10% = 0.00009 SOL · covered after 5.0 days`,
  switching to "already covered by yield" once the saved deposit date is older than that. The card
  header summarises position value, projected yearly profit, and the soonest break-even. Native
  rows state there is no protocol exit fee (deactivation costs only the network fee).
- Refresh: `LiquidStakingPanel` dispatches `solminer:liquid-updated` after a confirmed deposit or
  exit; `/staking` listens, bumps a refresh key, and reloads both liquid positions and records.
- Components: `GrowthBars` gained `labelMode="sol"` (percentages remain in the tooltip/aria);
  `GrowthRow` holds one pathway's bars, cost basis and break-even line.
- Tests: `growth.test.ts` (+9 covering `exitCostSol`, `breakEvenDays`, `formatGrowthSol`),
  `profit-tracker.test.ts` (8: per-provider slots, legacy attribution, partial/full clear, corrupt
  storage), `GrowthBars.test.tsx` (4) and `GrowthRow.test.tsx` (7) render the funded, uncovered,
  no-record and zero-position states.
- Verification limitation: the in-app browser has no wallet extension, so the funded card was
  verified by server-rendering the components with the user's real numbers (0.09 SOL JitoSOL,
  7.29% net APY, 0.1% exit → 0.00009 SOL fee, 5.0-day break-even), and the empty state was verified
  live at `/staking` with 0 console errors. A funded browser pass still needs a wallet.
- Gates at Stage 16: `tsc` clean, ESLint 0 errors (1 pre-existing warning in `StakingPageClient.tsx`), full suite
  377 passed / 12 skipped (45 files), `npm run build` clean. (Stage 17 counts below supersede these.)

---

## In-app chart-accuracy agent — 2026-11-17

Status: DONE (pure evaluator, API, hook, UI, tests). Non-custodial: the agent only reads data.

- Purpose: prove that every chart is fed by a live mainnet read, never a simulation, and that the
  read is fresh. It gives no price or yield advice.
- Pure engine: `src/lib/chart-audit/audit.ts` grades eight checks — demo switch, market source,
  market freshness, candle feed (source/data/freshness), candle chart vs fresh feed, staking chart
  vs fresh feed, position feed provenance, and 3s refresh cadence. Verdict is `live` / `degraded` /
  `critical`; any simulated source is critical, missing/stale/mismatched data is a warning.
- Transitions: `src/lib/chart-audit/alerts.ts` diffs consecutive snapshots with `diffAlerts()` so
  a stale/no-live-data/simulated/mismatch alert notifies **once on entry**, never on every 3s poll.
  History persists in `mulocoin.chart-audit.alerts.v1`; browser notifications are opt-in.
- Independent read: `GET /api/chart-audit?wallet=…&network=…&interval=…&stake=pubkey,…` reads
  `/api/market`'s server source, `fetchCandles()` directly, and both liquid adapters for the
  connected wallet. Native stake is re-read from the exact pubkeys the growth chart drew via
  `getMultipleAccountsInfo` (~0.7s warm) instead of an 8–21s `getParsedProgramAccounts` scan.
  `Cache-Control: no-store`, so each poll is a fresh second opinion.
- Bridge: `src/lib/chart-audit/telemetry.ts` is a tiny client store the charts write to after each
  refresh; the evaluator compares what the chart draws against the independent read (1% close
  tolerance, 2%/1e-5 SOL balance tolerance). Different candle intervals are skipped, not flagged.
- Hook: `src/hooks/useChartAudit.ts` polls every 3000ms. Options/notify live in refs so `run` is
  referentially stable and the polling effect stays mounted — a re-subscribing effect used to abort
  its own in-flight read on each 3s tick (`net::ERR_ABORTED`) and starve the auditor. Cleanup no
  longer aborts a healthy request; state updates are guarded by `mountedRef` instead. An in-flight
  guard prevents pile-ups under slow RPC, `visibilitychange` triggers an immediate recheck, hidden
  tabs are skipped, and no setState runs synchronously inside an effect.
- UI: `src/components/dashboard/ChartAuditCard.tsx` on `/`, `/trade` and `/staking`. Shows the
  LIVE/DEGRADED/CRITICAL badge, market/candle source, last verified time, all checks, active alerts,
  a "Recent" history strip, and Enable notifications / Clear controls.
- Real charts: `CandleChartCard` has no simulated random-walk path and now refreshes
  every 3s; `/staking` native + liquid positions also refresh every 3s. `/api/market` and
  `/api/mulocoin/candles` CDN caches were reduced from 30s/15s to 3s (browser `max-age=0`).
- Tests: `src/lib/chart-audit/audit.test.ts` (15: live verdict, demo mode, demo feeds, empty feeds,
  stale market/candle, interval slack, candle/balance mismatch, interval skip, no-wallet skip,
  no stale-telemetry warning without a wallet, refresh cadence, alert enter/exit idempotence).
- Gates: `tsc` clean, ESLint 0 errors (9 pre-existing warnings), full suite
  392 passed / 12 skipped (46 files), `npm run build` clean.

---

## Growth bar charts (native vs mSOL vs JitoSOL) — 2026-11-17

Status: DONE (lib, component, tests, UI, docs). Deployed to production.

- Lib: `src/lib/staking/growth.ts` — `projectGrowth({ netApyPct, balanceSol })` returns day / week /
  month / year points, each with the projected percentage and the SOL amount on the given balance.
  Sign is preserved, so a negative yield produces negative points (decline) instead of a zero bar.
  Month is 365/12 days, so its percentage is exactly `apy / 12`.
- Scaling: `growthBarFraction()` uses a square-root scale. Linear heights would make a one-day bar
  1/365th of the year bar (sub-pixel), so the chart would show one bar and three dots. Printed
  percentages remain exact; the footnote says the scale is square-root.
- Component: `src/components/staking/GrowthBars.tsx` — vertical bars, green gradient above the
  baseline for growth, red below it for decline, grey 2px for zero, `role="img"` with a spoken label
  and a per-bar tooltip carrying the SOL amount.
- Placement: `/staking` gets a "Profit growth by horizon" card above the positions summary with three
  charts — Native (selected validator's `BASE_YIELD × (100 − commission) / 100`), Marinade (6.98% net),
  Jito (7.29% net). The liquid projected-earnings card gets the same bars for the selected provider
  at 64px. (Superseded by the actual-position section above: the card now charts real holdings in
  SOL and no per-1-SOL hypothetical remains.)
- Tests: `growth.test.ts` (10 as shipped; 15 now, with Stage 16's break-even and SOL-label cases) — horizon order, APY fractions, month = year/12, SOL conversion,
  negative-yield preservation, NaN/Infinity guard, negative balance guard, scale guards, square-root
  fractions, label precision.
- Gates: `tsc` clean, ESLint 0 errors (1 pre-existing warning in `StakingPageClient.tsx`), full suite
  353 passed / 12 skipped (42 files), `npm run build` clean.

---

## JitoSOL integration (liquid provider #2) — 2026-11-16

Status: DONE (backend, frontend, recommendation, tests, docs). Deployed to production.

- Adapter: `src/services/liquid-staking/providers/jito/adapter.ts` implements the shared
  `ProviderAdapter` (JitoSOL mint `J1toso1uCk3RLmjorhTtrVwY9HJ7X8V9yYac6Y7kGCPn`, stake pool
  `Jito4APyf642JPZPx3hGc6WWJ8zPKtRbRs4P815Awbb`, program `SPoo1Ku8WFXoNDMHPsrGSTSG1Y47rzgn41SLUNakuHy`).
- Service: `src/services/liquid-staking/index.ts` registry — `getLiquidStakingAdapter("jito")`.
- API: all `/api/liquid-staking/*` routes accept `provider=marinade|jito` (defaults to `marinade`).
- UI: provider selector (Marinade mSOL / Jito JitoSOL) on the `/staking` Liquid tab; quote,
  deposit, position, exit and profit tracker are provider-scoped.
- Recommendation: `recommendStaking()` now returns `liquidProviders[]` comparison
  (mSOL vs JitoSOL) with reward-fee-adjusted net APY and liquidity tier.
- Fees surfaced: JitoSOL reward fee 4%, delayed unstake 0.1%, instant unstake ~0.03–0.3%.
- Known limitation: Jito devnet pool is outdated (v0.6.4, non-upgradable) — devnet tests use the
  documented devnet addresses; mainnet adapter verified via quote/rate logic.
- One real JitoSOL mainnet deposit has been executed through the app and verified on-chain
  (0.09 SOL → 0.068595283 JitoSOL). No real JitoSOL exit (instant or delayed) has been exercised yet.

## SOLMINER AI (existing, preserved) — Build Status

Last updated: 2026-11-15

### Stage summary (SOLMINER AI)

| Stage | Area | Status | Notes |
|---|---|---|---|
| 1 | Repository audit | DONE | Existing staking console, wallet flow, RPC rotation and admin auth reviewed. No working feature was replaced. |
| 2 | Live data engine | DONE | `getVoteAccounts()` from the existing server connection plus optional Stakewiz enrichment. Source attribution, freshness and failure warnings are recorded. |
| 3 | Independent scoring engine | DONE | Deterministic, versioned (`SOLMINER-SCORE-1.0`), seven weighted categories, confidence and risk derived from evidence. |
| 4 | Historical intelligence database | PARTIAL | Snapshots, alerts, recommendation history and source health are persisted through a JSON adapter. Production needs a durable shared database (see ARCHITECTURE.md). |
| 5 | Ranking engine | DONE | Base rankings, named rankings and four personalised profiles. |
| 6 | Mainnet eligibility verification | DONE | Server-side `verifyValidatorEligibility()` re-reads the vote account. Fail-safe policy stops staking on any missing fact. |
| 7 | Staking integration | PARTIAL | The staking console calls the eligibility API immediately before building a transaction and aborts on failure. Transactions are still assembled in the browser by the existing flow (the wallet remains the only signer); there is no server-side transaction builder. |
| 8 | Continuous monitoring | PARTIAL | `runMonitoring()` recalculates scores, records snapshots and emits alerts. Scheduling is one daily Vercel Cron run (Hobby plan limit). |
| 9 | Alerts | DONE | Transition-based CRITICAL / WARNING / INFORMATION alerts for new delinquency, recovery, newly failed eligibility, stale data, commission changes, skip-rate increases, score changes and stake changes. A first observation records a snapshot without flooding the feed. |
| 10 | Recommendation performance | PARTIAL | Every recommendation is stored with score, confidence, commission, APY and methodology version, and admin can review history. Automatic post-hoc accuracy reports (30/90/180-day outcomes) are not built yet. |
| 11 | User interface | DONE | Validator Intelligence panel on `/staking`: profiles, score, confidence, risk, rewards estimate, explanation, alternatives, and a verified `USE THIS VALIDATOR` action. |
| 12 | Administrator dashboard | DONE | `IntelligenceAdminSection` on `/admin`: portfolio summary, named rankings, top validators with breakdowns, monitoring health, alerts and recommendation history. Wallet-signature authenticated. |
| 13 | Tests and readiness | DONE | Unit tests cover scoring, eligibility, ranking, rewards and the store. A real-mainnet integration test exists behind `RUN_LIVE_TESTS=1`; it is intentionally not part of CI because it needs network access. |

## Implemented files

Engine (pure, no network):

- `src/lib/intelligence/types.ts`
- `src/lib/intelligence/scoring.ts`
- `src/lib/intelligence/ranking.ts`
- `src/lib/intelligence/rewards.ts`
- `src/lib/intelligence/eligibility.ts`
- `src/lib/intelligence/alerts.ts`

Server services:

- `src/services/validator-intelligence/data-source.ts`
- `src/services/validator-intelligence/recommendation-service.ts`
- `src/services/validator-intelligence/monitoring-service.ts`
- `src/services/validator-intelligence/history-store.ts`

API:

- `app/api/ai/recommendation/route.ts`
- `app/api/ai/validators/route.ts`
- `app/api/ai/eligibility/route.ts`
- `app/api/ai/rewards/route.ts`
- `app/api/ai/history/route.ts`
- `app/api/ai/monitor/route.ts`
- `app/api/ai/admin/route.ts`
- `app/api/ai/cron/route.ts`

UI:

- `src/components/intelligence/ValidatorIntelligencePanel.tsx`
- `src/components/intelligence/IntelligenceAdminSection.tsx`
- `src/components/staking/StakingPageClient.tsx`
- `src/components/admin/AdminPageClient.tsx`

## Tests

`npm run test` — 39 files / 334 tests passing (4 gated files skip unless `RUN_LIVE_TESTS=1`/`RUN_DEVNET_TESTS=1`), including:

- `src/lib/intelligence/scoring.test.ts`
- `src/lib/intelligence/eligibility.test.ts`
- `src/lib/intelligence/ranking.test.ts`
- `src/lib/intelligence/rewards.test.ts`
- `src/lib/intelligence/alerts.test.ts`
- `src/services/validator-intelligence/history-store.test.ts`
- `src/lib/staking/native-staking.regression.test.ts` (Stage 1, 16 tests)
- `src/lib/liquid-staking/recommendation.test.ts` (Stages 6+12, 10 tests)
- `src/lib/liquid-staking/security.test.ts` (Stage 9, 11 tests)
- `src/services/liquid-staking/liquid-staking.devnet.test.ts` (gated: `RUN_DEVNET_TESTS=1`)
- `src/services/liquid-staking/liquid-staking.mainnet-sim.test.ts` (gated: `RUN_LIVE_TESTS=1`)
- `src/services/liquid-staking/providers/jito/*` builder tests (Stage 12)
- `src/services/validator-intelligence/live.integration.test.ts` (gated: `RUN_LIVE_TESTS=1`)
- `src/services/validator-intelligence/delegation.integration.test.ts` (gated: `RUN_LIVE_TESTS=1`)

Live verification performed against Solana mainnet:

- 700 validators analysed, 662 eligible for recommendation.
- Top score ≈ 94.2/100 at MEDIUM confidence.
- A real vote account was independently verified as eligible for delegation.
- A monitoring run stored real snapshots and produced zero false alerts.
- A bogus address was rejected by the eligibility policy.
- The exact create-stake-account + delegate transaction was **simulated** on
  mainnet (read-only, `sigVerify:false`, never broadcast): it succeeds against a
  real vote account and fails against a nonexistent one. No real delegation was
  submitted, because that requires the user's own funded wallet signature.

## Delegation readiness

Delegation works, with one hard protocol constraint:

- **Minimum delegation is 1 SOL.** SIMD-0490
  (`stake_raise_minimum_delegation_to_1_sol`) is active on mainnet, so a stake
  smaller than `1_000_000_000` lamports fails with
  `StakeError::InsufficientDelegation` (`Custom:12`). This was confirmed by
  simulation: 0.01 SOL fails, 1 SOL succeeds.
- The staking console now reads the live minimum from
  `connection.getStakeMinimumDelegation()` (fallback 1 SOL), uses SOL-denominated
  presets, and blocks submission below that minimum with an explicit message
  instead of letting the chain reject it.
- The wallet must also cover the stake-account rent reserve
  (`StakeProgram.space` rent exemption, ~0.00167 SOL) plus network fees.
- Signing remains entirely in the user's wallet. The backend cannot and does not
  sign stake transactions.

## Production deployment

- Host: Vercel project `mulocoin-dashboard`, alias `https://www.mulocoin.online`.
- Latest production deployment: `mulocoin-dashboard-nsh6vhu9y-herberts-projects-c74116c1.vercel.app`
  (Ready, aliased to `mulocoin.online` / `www.mulocoin.online`, 2026-11-17). Verified live:
  - `/api/chart-audit` returns `{ demoMode:false, market:pumpfun, candles:onchain, count:20 }`.
  - `/staking` renders the Chart Accuracy Agent card. With no wallet connected it shows DEGRADED
    (correct: the genuine MULO candle feed's last swap is ~46 days old) with `PUMPFUN` / `ONCHAIN`
    sources, eight checks, one "Chart data went stale" alert fired once, and zero console errors.
  - Confirmed no `net::ERR_ABORTED` audit requests — 3 polls completed `200` (0 aborted) — so the
    stable-`run` hook fix removed the self-aborting poll starvation.
  - The prior deployment `mulocoin-dashboard-8vnhloooc-...` served the "Projected SOL profit on the
    positions you actually hold" card.
- `vercel.json` registers the daily monitoring cron `0 0 * * *` → `/api/ai/cron`.
- Required production variables: `CRON_SECRET` (authenticates the cron route;
  stored as a Vercel Secret and also kept locally in `.env.local`), plus the
  existing RPC/Helius keys.
- Verified in production: live recommendation (700 validators), real vote-account
  eligibility, `admin` 405/400 auth boundaries, cron `401` without a secret and a
  successful authorized monitoring run with 700 snapshots.

## Known limitations (must not be described as complete)

1. **Persistence is not production-durable.** The store writes to
   `/tmp/solminer-intelligence.json`. On Vercel this is per-instance and
   ephemeral, so history does not accumulate across cold starts. Replace with
   Postgres/Redis behind the same interface before claiming a long-term
   historical asset.
2. **Monitoring cadence is daily.** Vercel Hobby allows one cron per day. Real
   intra-day monitoring needs a paid plan, an external scheduler, or an
   event-driven worker.
3. **No server-side staking transaction.** The existing client-side flow is
   preserved. Verification is enforced via the backend eligibility API, but a
   determined caller could bypass the UI. A server-signed/built transaction
   endpoint would be required for strict architectural enforcement.
4. **Stakewiz enrichment is best-effort.** When it fails, scores fall back to
   RPC-derived evidence with lower confidence. Uptime and estimated APY are
   then absent rather than invented.
5. **No LLM dependency.** Explanations are deterministic templates. The system
   stays functional without any external AI model.
6. **Recommendation outcome tracking is recorded, not scored.** There is no
   automated 30/90/180-day accuracy report yet.
7. **Methodology change workflow is documented, not automated.** There is no
   admin UI to propose/approve a new weight version.

## Next work

1. Swap the JSON store for a durable database adapter.
2. Add recommendation outcome evaluation (counterfactual and actual).
3. Raise monitoring frequency and add operational alert delivery.
4. Add methodology version registry and admin approval workflow.
5. Add edge rate limiting on the public `/api/ai/*` reads.
