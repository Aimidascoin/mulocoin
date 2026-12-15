# MuloCoin — Build Status

Last updated: 2026-12-15

**Project:** MuloCoin Dashboard — non-custodial Solana token dashboard with
native + liquid staking and the embedded SOLMINER validator-intelligence engine.
**Current initiative:** Dual-pathway staking (native validator staking + liquid staking) per `docs/STAGE0_AUDIT.md`.

This file records what is actually implemented, what is partial, and what is
still missing. It is updated after every stage.

## Current status (verified live 2026-12-15)

- **Deployment:** Vercel project `mulocoin-dashboard` is git-connected to
  `Aimidascoin/mulocoin` (`main` = production branch); every push to `main`
  auto-deploys. Live site: https://www.mulocoin.online
- **Health/observability:** `/api/health` all checks pass;
  `durableStore=true`, `alertsConfigured=true` (Upstash Redis provisioned,
  intelligence backend `redis:mulo:intelligence:store`). This supersedes
  older follow-up notes below that reported these as unprovisioned.
- **Trust/SEO (Phase A, deployed):** homepage/analytics server-render the
  verified snapshot (mint/freeze renounced, RugCheck, curve) for crawlers;
  FAQ answers "Is MuloCoin a scam or legit?" in visible text + FAQPage
  schema; trade page carries static trust facts. Google AI answers shift
  with recrawl — monitor weekly (see `docs/THIRD_PARTY_PROFILES.md`).
- **Trading fees (aligned 2026-12-15):** estimates, preview and FAQ all
  state the verified model — pump.fun program fee 1.25% deducted inside
  the curve amount/output, MuloCoin partner fee 0.5% as a separate on-top
  transfer (`MULOCOIN.tradingFeePct = 0.0125`, partner ratio env-driven,
  live 0.005). Server quote `expectedOut` is net of both fees.
- **Staking exits:** native deactivate/withdraw are epoch-aware (status +
  withdraw gating from on-chain epochs) with two-step confirms; Marinade
  delayed-exit tickets are listed and claimable in-panel
  (`/api/liquid-staking/exit/tickets`, `/exit/claim/prepare`); Jito delayed
  exits mature into a stake account withdrawable via native positions.
- **Growth baseline (2026-12-15):** 4 holders, 0.222/85 SOL curve (0.26%),
  24 trades, fee wallet 0.011 SOL. Plan: `docs/GROWTH_PLAN_30D.md`,
  posts `docs/WEEK1_POSTS.md`…`docs/WEEK4_POSTS.md`, `docs/MONTH2_POSTS.md`.
- **Not yet:** DexScreener indexing (0 pairs at writing — claim profile
  when indexed), CoinGecko/CMC listing (reapply post-graduation), aiohttp
  monitor + Pro-gated alerts (gated on holder/volume traction).

## Status legend

- **DONE** — implemented, wired and covered by tests or a live check.
- **PARTIAL** — implemented with a documented limitation.
- **PLANNED** — designed but not built.
- **NOT STARTED** — not yet begun.
- **REMOVED** — was built, later removed at the user's request.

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
| 7 | Unified dashboard | DONE | Combined positions summary card on `/staking` and full `/portfolio` integration: liquid SOL, native stake accounts, mSOL/JitoSOL SOL equivalents, MULO, total USD and four-way allocation, with honest "Unavailable" states. |
| 8 | Exit & withdrawal | DONE (partial) | Liquid: instant + delayed unstake (prepare/quote/verify routes + panel UI). Native: deactivate + withdraw builders + per-position buttons. |
| 9 | Security & testing | DONE | `src/lib/liquid-staking/security.ts` + tests (allowlists, staleness). Security review: allowlisted addresses, no client-trusted rates, fail-closed. |
| 10 | Production readiness | DONE | Deployed `dpl_3hyhguBN8Bfmhi4qCJomXtvoMmU5`. All routes verified on production. |
| 11 | Documentation & handover | DONE | `docs/STAGE0_AUDIT.md`, `docs/NATIVE_STAKING.md`, `docs/PROVIDER_COMPARISON.md`, BUILD_STATUS.md. |
| 12 | JitoSOL second liquid provider | DONE | `src/services/liquid-staking/providers/jito/adapter.ts` + service registry. Provider selector (mSOL/JitoSOL) in liquid tab; quote/deposit/position/exit/verify wired to the selected provider. Recommendation returns multi-provider comparison (`liquidProviders`). Tests: JitoSOL comparison cases in `recommendation.test.ts`. |
| 13 | Live provider comparison + scored pick | DONE | `GET /api/liquid-staking/compare` reads both adapters' live on-chain rates and fees, then `src/lib/liquid-staking/provider-score.ts` scores them 0–100 (reward fee 45%, delayed exit 20%, instant exit 20%, liquidity 15%). Liquid tab renders a side-by-side provider table (rate ✓ live, fees, exit route, status, Select), a scored recommendation for the entered amount, SOL + USD presets, and a cross-provider "Liquid positions" list. Combined `/staking` summary now reads both mSOL and JitoSOL balances. 9 new scoring tests. |
| 14 | Projected earnings card | REMOVED | Superseded by stage 21 — APY projections were removed at the user's request. `earnings.ts` now exposes only `netApyPctForProvider` (a current rate shown as context). |
| 15 | Growth bar charts (native vs mSOL vs JitoSOL) | DONE | `src/components/staking/GrowthBars.tsx`: vertical day / week / month / year bars per pathway, green for real growth and red for a real decline. Fed only by measured daily snapshots (stage 21) — a horizon with no real history stays locked with "need Nd". Bar heights use a square-root scale so a small real day change stays visible; printed values are exact. |
| 16 | Actual-position growth + withdrawal break-even | DONE | The growth card now charts the user's real holdings in SOL (native stake accounts, live mSOL/JitoSOL balances) instead of a per-1-SOL hypothetical. Deposit cost basis is stored per provider (`solminer:liquid:positions`), legacy single-slot records adopt only the sole funded provider, and partial exits shrink the basis. Each row shows invested → current, gain since deposit, the exit fee priced on that position, and the days of yield needed to cover it. Zero positions render an empty state. Cross-component `solminer:liquid-updated` event refreshes the card after deposit/exit. 5 new growth/sol-label tests, 8 record tests, 11 component tests. |
| 17 | In-app chart-accuracy agent + data-integrity alerts | REMOVED | Superseded by stage 20 — the card, polling hook, telemetry bridge, evaluator, alerts, API route and tests were removed at the user's request. The 3s live chart refresh from stage 17 remains. |
| 18 | Percentage growth on the bars | DONE | `GrowthBars` gained a `both` label mode (default): each rising bar shows its percentage growth as the primary, colour-coded label with the exact SOL profit underneath, so the percentage is visible as the chart goes up. `sol` / `pct` single-label modes remain for callers that need them. Both `/staking` call sites now use the default. |
| 19 | Remove all simulation/demo data paths | DONE | Deleted `src/lib/demo.ts` and the `DEMO_MODE` switch; removed every demo branch from the data hooks, the market service, the trade panel and settings UI; narrowed the `source` unions so a `demo` provenance can no longer be represented; APIs now report `demoMode: false`. Every figure is a real mainnet read. |
| 20 | Remove chart-accuracy agent | DONE | Removed the Chart Accuracy Agent card from `/`, `/trade` and `/staking` at the user's request. Deleted `ChartAuditCard`, `useChartAudit`, the `src/lib/chart-audit/` bridge/evaluator/alerts, `/api/chart-audit` and its tests, plus all telemetry reporting in the candle and staking charts. Charts still refresh from live mainnet sources every 3 seconds. |
| 21 | Real growth readings, no projections | DONE | Replaced every APY-based profit figure with measured readings. `src/lib/staking/growth-history.ts` stores one daily SOL-balance snapshot per wallet/pathway in the browser; `realGrowth()` unlocks a day/week/month/year bar only when real history exists, otherwise shows "need Nd". Removed `projectGrowth`, `breakEvenDays`, `projectEarnings`/`earningsUsd` and their tests. Exit-fee coverage now reports a real shortfall; a stale saved deposit basis is flagged. |
| 22 | Wallet-scoped deposit basis | DONE | Liquid cost basis now stored per wallet + provider in `solminer:liquid:wallet-positions:v1`; old browser records migrate once into the wallet that actually holds each token. Two wallets (e.g. Solflare jtoSOL + Jupiter mSOL) in the same browser no longer cross-contaminate "since deposit". Reworded the amber warning to name old records / different wallets instead of assuming a withdrawal. |
| 23 | Stable connected-wallet balances | DONE | Fixed "Loading balance..." that hung or flashed every 15/30s and balances that vanished after a few seconds. `src/context/wallet/balance-state.ts` is a pure, tested reducer: loading only before the first reading for a wallet, stale-while-revalidate on transient failure, error only with no prior data. `WalletConnectionProvider` no longer depends on `prices` (15s poll only), aborts requests after 15s, and derives USD values from live prices. `WalletButton` always shows a known balance. `server-balances.ts` parallelises independent RPC reads and bounds them with timeouts. 7 new tests. |
| 24 | Remove duplicate RPC 429 retries | DONE | `@solana/web3.js` was retrying every HTTP 429 five times with exponential backoff (~7.5s) on top of the app's own endpoint rotation, causing 45–100s responses and a flood of "Retrying after ..." logs. All `Connection` instances now set `disableRetryOnRateLimit: true`; `resilientFetch` / `withRpcRotation` remain the only retry owners. 1 new regression test. |
| 25 | Wallet connection failure after ~2s | DONE | Hardened `WalletModal`: removed the 100x/10ms `select()` loop in favour of at most two committed selections, waits for any in-flight adapter `autoConnect` before a manual connect, and coalesces every modal/double-click into one connect request. A real adapter session now wins over a late error event. `getFriendlyError()` explains wallet connection failures and overlapping requests; typed `WalletConnectionError` is covered. Adapter errors and `connect-start` / `connect-recovered` are recorded in `/api/trade/diagnostics`. 3 new tests. |
| 26 | Remove competing background wallet prompt | DONE | Deep diagnostics review showed no `connect-error` / `adapter-error` after stage 25 — only `state-disconnected`. The remaining ~2s failure path was `autoConnect`, which can open a wallet prompt on page load that rejects before the user clicks Connect. `WalletProvider` now uses `autoConnect={false}`; wallet connections happen only from an explicit user action. Added `modal-open`, `select-attempt` and `connect-invoked` diagnostics with stored wallet name, detected wallets, selected wallet and connecting state. |
| 27 | False "Deposit failed" + cross-provider position | DONE | On-chain audit of `CjuMwb…QKn` proved both 0.09 SOL deposits settled (17 Nov → JitoSOL `0.068595283`, 18 Nov → mSOL `0.063429815`), but a confirmation timeout or a 503 from the verify/position APIs was shown as "Deposit failed" and left the previous provider's balance on screen. `confirmSentTransaction()` now falls back to signature status before calling a timeout a failure; deposit basis is recorded as soon as the signature is final; verification became best-effort with an honest warning; position reads are request-scoped and provider/wallet validated, and cleared on selection change. Both adapters verify with `searchTransactionHistory: true`. The profit tracker now offers "Forget saved record" when a basis is flagged stale, so a wrong local note can be cleared without touching on-chain tokens. 4 new tests. |
| 28 | On-chain deposits in the UI + accurate wallet saldo | DONE | A cleared or never-written browser basis left `/staking` saying "No local deposit record" even though the deposit was settled on-chain. `src/services/liquid-staking/deposit-history.ts` + `GET /api/liquid-staking/deposits` now reconstruct real deposits from the wallet's own signed mainnet transactions: the tx must succeed, touch a verified provider program **and** mint, give the wallet a positive token delta, and yield a positive SOL debit after removing the network fee and any new ATA rent. A shared `useLiquidDeposits()` hook feeds both components: the growth card now shows each deposit's date, SOL in, tokens out and a signature link, and a missing basis is restored idempotently from verified deposits (never overwrites a local note, never resurrects a deliberately cleared one, refuses a balance mismatch rather than inventing a loss). The liquid panel has a "Recent on-chain deposits" list. Wallet saldo now includes liquid staking: `/api/wallet/[address]` reports `marinadeStakedSol`, `jitoStakedSol`, `liquidStakedSol` and `totalSol` from the adapters' live positions; a failed read is `null` (unknown), never `0`. `WalletButton` shows total SOL with a spendable/staked breakdown and includes staked SOL in portfolio USD. Verification against `CjuMwb…QKn` surfaced two real RPC bugs, both fixed: (1) `solana-rpc.publicnode.com` answers `getSignaturesForAddress` with a TRUNCATED non-empty list (1 of 25), which `resilientFetch` accepted — it now keeps the fullest signature list across endpoints for paginated history reads, benefiting trades/candles too; (2) a v0 transaction with unresolved address-table lookups made `message.getAccountKeys()` throw and abort the whole history loop — the parser now uses static keys, resolves loaded addresses best-effort, and never throws. Both deposits (Marinade 0.09 → 0.063429815 mSOL, Jito 0.09 → 0.068595283 JitoSOL) now show; wallet saldo reads `totalSol ≈ 0.18863` (0.00859 spendable + 0.18004 staked). 15 new tests. |
| 29 | Wallets take long to connect | DONE | The connect handler added human-scale latency on top of the wallet's own approval step: a 5s wait for any in-flight `connecting`, up to 3s of 50ms polling to confirm `select()`, a fixed 50ms sleep, and a 100ms success poll. `src/components/wallet/WalletModal.tsx` now selects the wallet, waits only for React to commit that choice (layout-effect refs + 10ms poll, one render not seconds), fires the real connect immediately, and verifies success from the adapter's authoritative `connected && publicKey` state. No settle wait, no selection poll loop, no sleep. Double-click coalescing and the "never claim connected without a public key" rule are preserved; `autoConnect={false}` stays (no background prompt). Added `src/lib/wallet/connect-helpers.ts` (`hasRealConnection`, `waitFor`) with 6 unit tests. Full gates: tsc clean, lint 0 errors/9 pre-existing warnings, 412 passed/12 skipped, build clean. Deployed to `www.mulocoin.online`. |
| 30 | Simple real % growth for all stakings | DONE | The growth card now answers only "is my investment growing, and by what % over day / week / month / year". Earnings, invested basis, stale-basis and exit-fee detail were removed from the card (`percentOnly` mode in `GrowthRow`). Liquid mSOL/JitoSOL bars use **real** historical SOL-denominated rates: `GET /api/liquid-staking/rate-history` reads CoinGecko `market_chart?vs_currency=sol` (`msol`, `jito-staked-sol`) over `days=2` (hourly, precise day baseline) and `days=365` (week/month/year), and computes every % inside that ONE consistent series so a market premium can never flip a bar's sign. Rates are cached 30 min client + server with stale-on-failure; `useLstRateHistory()` fetches both providers; `rateGrowthPoints()` maps real changes to bars. Native staking keeps personal daily-snapshot bars (`need Nd`) since it has no traded rate. Bars are green for real growth, red for real decline, with no projections or APY gains. 5 new tests. Gates: tsc clean, lint 0 errors/9 pre-existing warnings, 417 passed/12 skipped, build clean. Deployed `dpl_XW1MiQmTkKhru1dmWmr3wuBPiJhz`, READY, aliased to `www.mulocoin.online`; live `/staking` and both rate-history endpoints verified 200. |
| 32 | DD/MM/YYYY, % axis, growth report | DONE | Dates now in DD/MM/YYYY. Chart gains a left-side % axis (0, ±5, ±10 ...). Each investment shows a growth report with multi-window real readings (3 days, 1 week, 10 days, 1 month, 3 months, since inception) plus plain-English narration of up/down moves. Nothing projected. Gates: tsc clean, lint 0 errors/9 warnings, 411 passed/12 skipped, build clean. Deployed `dpl_HfVTgjrQP2PdfJVdHGk5T21ydyhH`, READY, aliased to `www.mulocoin.online`. |
| 33 | Staking revenue: fee, MULO buyback, referrals | DONE | A disclosed deposit-only platform fee (default 0.10%, hard cap 1%) is appended to the SAME wallet-signed transaction as a plain SOL transfer — 80% treasury / 20% MULO buyback wallet. No exit fee, no custody, no backend fund movement. `deposit-history.ts` subtracts those transfers so the growth basis stays truthful. Marinade referral code and Jito/SPL referral account are optional env config. New read-only buyback wallet panel on `/staking`. Gates: tsc clean, lint 0 errors/8 warnings, 422 passed/12 skipped, build clean. |
| 34 | SEO staking learning pages | DONE | Five static educational pages target high-intent Solana staking searches: how to stake SOL, mSOL vs JitoSOL, native vs liquid staking, is staking SOL safe, and rewards explained. Shared `LearningPage` emits Article + FAQPage JSON-LD from the visible content; a read-only live card uses `/api/liquid-staking/compare` for mainnet exchange rates and published provider settings. No APY, demo data, or projected gains. Every page links to `/staking`; FAQ and sitemap link to all five. Gates: tsc clean, lint 0 errors/8 warnings, 422 passed/12 skipped, build clean. Deployed `dpl_8EDQ7bv4ikxcVBiN5S6iAtZDcpNn`, READY, aliased to `www.mulocoin.online`. |
| 31 | ONE simple growth graph from deposit | DONE | Replaced the Day/Week/Month/Year bars with a single graph per investment showing growth from the day the user deposited (inception-anchored), in % and SOL, auto-updating with the live balance. `src/lib/staking/inception-growth.ts` computes personal growth from verified on-chain deposits (sum of `depositedSol`, earliest `blockTimeMs`) with the saved basis as fallback, filtering daily snapshots to strictly after the deposit and appending the live point; a >25% mismatch between deposits and balance is treated as incomplete history (not a fake +100% gain) and shows 0. `src/components/staking/GrowthChart.tsx` renders one SVG line per investment. Applied to /staking (mSOL, JitoSOL, Native) and the liquid panel. Removed the CoinGecko rate-history API, `useLstRateHistory`, `rateGrowthPoints`, `GrowthBars` and the confusing earnings/APY/fee detail from the card. 14 new tests. Gates: tsc clean, lint 0 errors/9 pre-existing warnings, 411 passed/12 skipped, build clean. Deployed `dpl_7PR8FFaWUBJAEnq87VN5tKHpK1rf`, READY, aliased to `www.mulocoin.online`. |
| 35 | Direct on-chain referrals + real-data proof page | DONE | `?ref=<wallet>` pays 25% of the existing 0.10% deposit fee straight to the verified referrer inside the depositor's own wallet-signed transaction (public `MULO_REFERRAL:` memo — no custody, no later payout). Remaining 0.075% funds treasury/buyback; fee cap and no-exit-fee unchanged. `/proof` publishes real on-chain deposits, live provider positions and inception growth with explorer links, no projections. A pure, unit-tested availability guard makes failed reads show "Unavailable", never a verified zero. Gates: tsc clean, lint 0 errors/7 warnings, 442 passed/12 skipped, build clean. Deployed `dpl_EszBLvxbvzRYRi5Dhc7JQiAFrMHF`, READY, aliased to `www.mulocoin.online`. |
| 36 | Learning hub + long-tail SEO expansion | DONE | Added a `/learn` hub and eight more plain-English guides (13 total): epochs, validator vs stake pool, liquid staking safety, mSOL depeg, JitoSOL fees, unstaking, wallet safety, staking tax records. Shared `src/lib/learning-guides.ts` registry drives the hub, sitemap and cross-links. `LearningPage` now emits `datePublished` / `dateModified` plus `BreadcrumbList` JSON-LD and a visible breadcrumb; the hub emits `CollectionPage`. Sitemap gained `/learn` and `lastModified` only on pages actually changed. `/learn` is linked from the staking header and FAQ hero; every guide links back to the hub. Still real-data only: no APY, projections or invented numbers. Gates: tsc clean, lint 0 errors/7 warnings, 442 passed/12 skipped, build clean. Deployed `dpl_EeiGq6crT8WeSwAJ5zYTQS9cAsfh`, READY, aliased to `www.mulocoin.online`. |
| 37 | AI-overview answer, Learn discoverability, creator nav conflict | DONE | Removed `/creator` from the public sidebar nav so all four signals (noindex, robots disallow, sitemap omission, no public link) agree the restricted admin page is private. Added `/learn` to the main Resources menu and upgraded the staking header link into a visible gold shortcut button. Rewrote the FAQ answer for "Why do AI search results warn about MuloCoin?" to address the AI Overview's actual claims with sourced wording: standard pump.fun program, no formal audit, no paid reviews, an intentionally anonymous team with on-chain addresses and official channels as the verifiable substitute, non-custodial, US-based and not SEC/CFTC registered. No invented audit, team member or licence. Gates: tsc clean, lint 0 errors/7 warnings, 442 passed/12 skipped, build clean. Deployed `dpl_FfCvUkZQCNh72SvgmE1SeaQV5y9b`, READY, aliased to `www.mulocoin.online`. |
| 41 | Photon added; verify checklist + score caveat | DONE | Added Photon as a seventh independent source on `/verify` (real MULO pair confirmed live: mint/freeze disabled, LP burned 100%, top-10 0.79%, 0 security issues). GeckoTerminal and Photon URLs now derive from the shared `MULO_BONDING_CURVE` constant instead of a hardcoded pool address. Added an explicit note that these tools are independent sources, not endorsements/audits/paid listings, that scores differ by methodology, and that no referral or tracking parameters are used; plus a three-step "check the contract yourself" checklist. The user's `gmgn.ai/sol/token/solscan_…?utm_source=solscan` URL was deliberately not used: the site already links the canonical GMGN URL without the `solscan_` partner prefix or tracking parameter. Gates: tsc clean, lint 0 errors/7 warnings, 442 passed/12 skipped, build clean. Deployed `dpl_7seWSjyf5Cpi1ok12rxxLSwysHHm`, READY, aliased to `www.mulocoin.online`. |
| 40 | GeckoTerminal + Bubblemaps added to /verify | DONE | Added two more independently verifiable third-party sources to `/verify`: GeckoTerminal using the real MULO/SOL bonding-curve address `BPbS4oFJEBP4kT3JrZWbQyJu3EgfQ7TpcRFsm4PsruuW` (confirmed live: pool, reserves, holder count, mint/freeze disabled, 100% locked liquidity) and Bubblemaps using the canonical mint URL with `chain=solana` (confirmed HTTP 200; Solana is a supported chain). Stripped all `utm_source=solscan` tracking parameters. DEXTools was deliberately NOT added: its server returns 403 to automated checks and its `pair-explorer` path expects a pair address, so the submitted mint URL could not be confirmed. Gates: tsc clean, lint 0 errors/7 warnings, 442 passed/12 skipped, build clean. Deployed `dpl_5HyxVnDYZ82eJQV1UMYcCpnn1KMX`, READY, aliased to `www.mulocoin.online`. |
| 39 | DexScreener added to /verify | DONE | Added DexScreener to the `VERIFY_LINKS` list on `/verify` using the clean canonical URL (no `utm_source` tracking parameter) for the confirmed MULO mint `CrW8SUAiL7hvCTkKL4esWyTE5XiqANZZo5sW3GXQpump`. No new index submission is needed or possible for a third-party domain: Google crawls dexscreener.com independently; our job is only to link to it from our own pages (already done on `/tokenomics`, `/status`, `/rug-check`, the verify strip and the risk card). Gates: tsc clean, lint 0 errors/7 warnings, 442 passed/12 skipped, build clean. Deployed `dpl_CUAXkXg3HUtR3seG36PKd3iZXmVE`, READY, aliased to `www.mulocoin.online`. |
| 43 | Google readiness + content + ads pack | DONE | Live technical SEO audit (titles, descriptions, canonicals, robots, sitemap, structured data, verification file all confirmed correct). Added five search-targeted guides (what is MULO, how to buy MULO, bonding curves, graduation/PumpSwap, token safety) plus a new "Tokens & trading" hub category. Wrote `docs/GOOGLE_READINESS.md` and `docs/GOOGLE_ADS_PACK.md` (keywords, compliant ad copy within Google limits, negative keywords, budget caps, human checklist). |
| 44 | Backend intelligence: funnel + Owner Daily Brief | DONE | Phase 1–3 owner-only, invisible to visitors: privacy-light first-party funnel aggregates (allowlisted daily counters only — no wallets/IPs/query strings, 90-day retention, Redis-durable when configured), deterministic OWNER-BRIEF-1.0 engine (health, monitoring freshness, source health, setup checklist, rewards liability vs treasury, pool cap, pending redemptions, curve progress), `/admin` OwnerBriefSection, daily cron digest with critical-only webhook. No third-party analytics, no LLM numbers. Design + privacy contract in `docs/BACKEND_INTELLIGENCE.md`. Deployed `dpl_B7fApXo6EiJ2tFacGtAEsTj3t49z`, READY, aliased to `www.mulocoin.online`; live `/api/health` ok + `tradingEnabled=true`, telemetry 204, admin brief rejects unauthenticated calls (400). Operator follow-ups unchanged: production still reports `durableStore=false` / `alertsConfigured=false` until Upstash Redis + `OPS_ALERT_WEBHOOK_URL` are provisioned — the brief flags both. |
| 42 | Maturity hardening (CI, security, ops, portfolio) | DONE | Added GitHub Actions CI + E2E, server-side delegation gate, edge rate limiting, durable-store adapter, structured logs + webhook alerts, admin audit log, coverage floor, and full `/portfolio` staking integration. Gates: tsc clean, lint 0 errors/0 warnings, 478 passed/12 skipped, coverage 52.56% statements, build clean, E2E 12 passed. Deployed `dpl_4s6XbG72pTiwg8agKXCF8hATyAQv`, READY, aliased to `www.mulocoin.online`. |
| 38 | Rewards mechanics explained concretely | DONE | `/rewards` now publishes a five-step "How rewards work" section built from the real `src/lib/rewards/quests.ts` rules: three quests (daily check-in 100, hold 100K MULO 150/day verified on-chain, first buy 300 once with an on-chain-verified tx proof), 500 pts/wallet/day and 10,000 pts/global/day caps, one-time message signature with replay protection (never a transaction or token approval), optional 200-pt locked referrer, and graduation-gated treasury redemption with a live rate from the API and automatic refund on cancellation. Added a "What this is not" section making clear it is not yield/mining, not a token, not an automatic on-chain payout, and that no points exist until the ledger connects. Replaced the vague "Opening soon" paragraph with the exact configuration gate. No rate, payout or points invented. Gates: tsc clean, lint 0 errors/7 warnings, 442 passed/12 skipped, build clean. Deployed `dpl_FX61WyKt5phRH7Y4qW9Rh5wU3ZXK`, READY, aliased to `www.mulocoin.online`. |
---

## Google readiness + growth material — 2026-11-30 (stage 43)

Status: DONE (no ads published — that requires the operator's Google account).

- Live audit confirmed correct titles, meta descriptions, self-referencing
  canonicals, a `robots.txt` that hides private pages and points to the sitemap,
  Organization/WebSite/Article/FAQPage/BreadcrumbList structured data, deployed
  OG image and Google verification file, and `metadataBase`.
- Added five indexable guides to the shared registry so the hub and sitemap pick
  them up automatically; hub metadata and the shared `dateModified` refreshed.
- `docs/GOOGLE_READINESS.md`: what is already correct, what was changed, and the
  four actions only a human can do in Search Console / Google Ads.
- `docs/GOOGLE_ADS_PACK.md`: three campaigns, keyword groups, negative keywords,
  ad copy verified within Google's 30/90 character limits, capped budgets and
  an honest measurement plan. No profit or APY claims.

## Maturity hardening — 2026-11-30 (stage 42)

Status: DONE. Deployed `dpl_4s6XbG72pTiwg8agKXCF8hATyAQv`, READY, production
target aliased to `https://www.mulocoin.online`.

- Native delegation is now built server-side by `/api/staking/delegate/prepare`:
  fresh eligibility verification, live minimum/rent reads, reuse protection,
  client-generated stake keypair (public key only). The wallet stays the only signer.
- `proxy.ts` rate-limits public APIs at the edge (120/60/30 req/min tiers) with
  `X-RateLimit-*` and `Retry-After` headers.
- Intelligence history has a durable Upstash Redis adapter behind the existing
  interface; local JSON remains the dev fallback. Admin actions are audited.
- Structured JSON logs, optional webhook alerts, enriched `/api/health`, V8
  coverage floor, Playwright smoke tests and a documented manual wallet runbook.
- `/portfolio` now includes native stake accounts, mSOL/JitoSOL equivalents,
  total USD and four-way allocation with honest "Unavailable" states.
- Docs reconciled under the MuloCoin name, with SOLMINER documented as the
  embedded validator-intelligence engine.

Live checks: `/`, `/staking`, `/portfolio`, `/api/health`, `/api/market` all
HTTP 200; `/api/health` reported `status=ok`, `tradingEnabled=true`,
`logFormat=json`; `/api/market` returned `X-RateLimit-Limit: 120`; the
delegation prepare endpoint rejected an invalid body with HTTP 400.
Operator follow-ups: provision `UPSTASH_REDIS_REST_URL`/`TOKEN` (production
currently reports `durableStore=false`) and `OPS_ALERT_WEBHOOK_URL`; engage a
reviewer using `docs/SECURITY_REVIEW_SCOPE.md`.

## Referral program + real-data proof page — 2026-11-21 (stage 35)

Status: DONE.

- The disclosed deposit fee stays 0.10% by default with a 1% hard cap; withdrawals
  are never charged. With a verified referrer the split is 0.025% to the referrer
  (paid directly in the depositor's signed transaction), 0.015% buyback, 0.06%
  treasury. Without a referral the previous 80/20 treasury/buyback split applies.
- `src/lib/liquid-staking/referral.ts` canonicalises and validates the `?ref=`
  wallet (on-curve; self, treasury, provider programs, mints, pool/provider
  accounts, system and memo programs are blocked). `/staking?ref=...` validates
  the link, switches to the liquid panel, and shows the exact referrer address
  plus the exact SOL amount before signing. The invite copy-link button appears
  only for a connected wallet.
- Marinade's referral program has been paused since 8 May 2026; no income is
  assumed from it.
- `/proof` reads only `CjuMwb…QKn`'s own signed deposits and live provider
  positions. Baseline = sum of verified deposits; live point = current SOL value
  of mSOL + JitoSOL. No saved snapshots, no APY, no projections. Both provider
  positions are preferred over a possibly-partial wallet snapshot.
- `src/lib/staking/proof-availability.ts` is a pure, unit-tested guard: a failed
  deposit read, failed position read, or partial snapshot yields "Unavailable"
  and never `0.000000 SOL` / "no deposits found". Growth is withheld until all
  required reads succeed, and the chart never suggests depositing on a failed read.
- Verified on the final deployment: `/proof` showed 0.180000 SOL real deposits,
  0.180091 SOL live value, +0.0504% inception growth and both real explorer
  links; a simulated 503 refresh showed "Unavailable" everywhere with no false
  zero. `/staking?ref=CjuMwb…QKn` showed the exact address and
  `≈ 0.000250000 SOL` with a clean `0.025% / 0.075%` split.


## Learning hub + long-tail SEO expansion — 2026-11-21 (stage 36)

Status: DONE.

- `src/lib/learning-guides.ts` is the single source of truth for the hub, the
  sitemap and cross-links: 13 guides in five categories plus shared freshness
  dates (`LEARNING_PUBLISHED_AT` / `LEARNING_MODIFIED_AT`, 2026-11-21).
- New `/learn` hub groups all 13 guides by category with `CollectionPage` and
  `BreadcrumbList` JSON-LD. `LearningPage` now adds `datePublished`,
  `dateModified` and `BreadcrumbList` to the existing Article + FAQPage JSON-LD,
  a visible breadcrumb, and an automatic "All learning guides" link.
- Eight new long-tail guides: `solana-staking-epochs-explained`,
  `solana-validator-vs-stake-pool`, `is-liquid-staking-safe`, `msol-depeg-risk`,
  `jitosol-fees`, `how-to-unstake-sol`, `solana-wallet-safety-staking` and
  `solana-staking-tax-records`. Content uses live provider data (where relevant)
  and published provider settings; the tax guide explicitly says it is not tax
  advice. No APY, projected gains, demo data or invented numbers.
- `app/sitemap.ts` now includes `/learn` and every guide, with `lastModified`
  only on the pages actually changed (16 entries: `/staking`, `/proof`, `/learn`
  and 13 guides). `/learn` is linked from the staking header and the FAQ hero;
  each guide links back to the hub and to `/proof`.
- Gates: tsc clean, ESLint 0 errors / 7 pre-existing warnings,
  442 passed / 12 skipped, `npm run build` clean (all 14 learning routes
  prerendered). Production verified on `dpl_EeiGq6crT8WeSwAJ5zYTQS9cAsfh`:
  `/learn`, all 13 guides and `/sitemap.xml` HTTP 200; sitemap shows the
  `lastmod` values; a new guide renders Article + FAQPage + BreadcrumbList with
  dates and a correct canonical; the hub renders 13 cards with CollectionPage;
  no browser console errors. Google Search Console submission and backlinks
  remain user-side tasks — code alone cannot make pages rank.


## SEO staking learning pages - 2026-11-21 (stage 34)

Status: DONE.

Five static pages were added for the highest-intent staking searches:

- `/learn/how-to-stake-sol`
- `/learn/msol-vs-jitosol`
- `/learn/native-vs-liquid-staking-solana`
- `/learn/is-staking-sol-safe`
- `/learn/solana-staking-rewards-explained`

Implementation notes:

- `src/components/seo/LearningPage.tsx` keeps every page in the same simple
  style as `/faq` — short answer, plain sections, FAQ cards, related guides and
  one CTA into `/staking`.
- `src/components/seo/LiveProviderData.tsx` reads `GET /api/liquid-staking/compare`
  on the client. It shows live mainnet SOL-per-token exchange rates, published
  reward/exit fees, liquidity labels, status, network and timestamp. It never
  renders APY, simulated growth, or placeholder numbers; unavailable APIs show
  an honest error state.
- Article and FAQPage JSON-LD are generated from the same visible title,
  description and FAQ text, so the structured data cannot disagree with the page.
- `app/sitemap.ts` includes all five paths. `app/faq/page.tsx` gained a
  "Solana staking basics" group linking to all five guides. Every new page links
  into `/staking`.
- Fee amounts and destinations were not changed. The guides only state that the
  deposit quote discloses any fee before signing and that withdrawals have no
  MuloCoin platform fee.

Verification:

- Gates: `npx tsc --noEmit` clean; `npm run lint` 0 errors / 8 pre-existing
  warnings; `npx vitest run` 422 passed / 12 skipped; `npm run build` clean.
- Local production server: all five pages rendered with heading, JSON-LD and CTA;
  sitemap included all five paths.
- Deployed `dpl_8EDQ7bv4ikxcVBiN5S6iAtZDcpNn`, READY, production target aliased
  to `https://www.mulocoin.online`.
- Live checks: all five pages, `/sitemap.xml` and `/staking` returned HTTP 200.
  Each page contained its expected heading, FAQ schema and staking CTA.

## Staking revenue: deposit fee, MULO buyback and provider referrals - 2026-11-21 (stage 33)

Status: DONE (configuration values are public and set in Vercel).

### 1. Transparent deposit fee (0.10% default)
- `src/lib/liquid-staking/revenue-config.ts` — public, env-driven config. `NEXT_PUBLIC_LIQUID_STAKING_FEE_BPS` defaults to `10` (0.10%), `0` disables, hard cap `100` (1%). Treasury defaults to the creator wallet.
- `src/lib/liquid-staking/platform-fee.ts` — fee math and `SystemProgram.transfer` instruction builder. Split uses `MULOCOIN.buybackFeeShare` (20% buyback / 80% treasury). An invalid treasury address disables the fee rather than risking a wrong transfer.
- Both provider adapters append the fee instruction(s) to the SAME transaction the wallet signs. The user stakes the full entered amount; the fee is added on top. Withdrawals are never charged.
- `LiquidStakingPanel` shows an upfront, plain-English disclosure before signing, including the estimated SOL fee, where it goes, and "no fee when you withdraw / we never hold your funds".
- `deposit-history.ts` detects transfers to the configured treasury/buyback wallets and subtracts them from the derived deposit, so the growth chart still measures only money actually staked. Historical deposits are unaffected.

### 2. MULO buyback funded by those fees
- 20% of every deposit fee is transferred on-chain to `NEXT_PUBLIC_LIQUID_STAKING_BUYBACK_WALLET` (a dedicated wallet is recommended for clean accounting).
- `GET /api/liquid-staking/fee-vault` reads that wallet's real SOL balance. `useStakingBuybackVault` refreshes every 30s; `StakingRevenueCard` on `/staking` shows balance, threshold, progress and plain-English explanation.
- Buybacks and burns are executed manually by the team — the backend never trades or takes custody. No projection or invented figure is shown.
- MULO-holder fee discounts and on-chain governance are deliberately NOT built yet (extra regulatory surface); they can be added later.

### 3. Liquid-staking provider referral fees
- `NEXT_PUBLIC_MARINADE_REFERRAL_CODE` — official Marinade referral account. When set, the adapter builds deposits through the Marinade referral program; the deposit-history allowlist accepts that program id.
- `NEXT_PUBLIC_JITO_REFERRAL_ACCOUNT` — wallet whose JitoSOL ATA receives SPL stake-pool referral pool tokens (the ATA must already exist). Invalid/missing values are ignored and never break a deposit.
- Both are empty by default: you must sign up with Marinade/Jito and paste the codes into Vercel env vars to activate.

### Verification
- `tsc` clean; lint 0 errors / 8 pre-existing warnings; 422 passed / 12 skipped; build clean.
- New tests: `platform-fee.test.ts` (9) and two deposit-history regression tests (fee excluded from basis, referral program accepted).
- Deployed `dpl_9LCvVivN46S65oWWVEwAx3s5femg`, READY, production target aliased to `www.mulocoin.online`.
- Live check: `/staking` HTTP 200 with the buyback card present; `/api/liquid-staking/fee-vault` HTTP 200 returning the real buyback wallet balance and threshold.

## DD/MM/YYYY dates, % axis and growth report - 2026-11-19 (stage 32)

Status: DONE.

- Dates are now shown as DD/MM/YYYY (e.g. 17/11/2026).
- The growth chart gains a left-side % axis with ticks at 0, ±5, ±10 ... so growth is readable at a glance.
- A growth report panel under each investment lists real % change over 3 days, 1 week, 10 days, 1 month,
  3 months and since inception, with plain-English narration of up/down moves. Windows without real history
  say "not enough history (need Nd)" — nothing is projected.
- Gates: tsc clean, lint 0 errors/9 warnings, 411 passed/12 skipped, build clean. Deployed
  `dpl_HfVTgjrQP2PdfJVdHGk5T21ydyhH`, READY, aliased to `www.mulocoin.online`.

## ONE simple growth graph from deposit - 2026-11-19 (stage 31)

Status: DONE. Non-custodial and read-only — the wallet still signs every transaction.

The user asked to remove the Day/Week/Month/Year breakdown entirely and show one simple graph
per investment that auto-updates from the day they deposited, in plain English, with the % and
the SOL amount. The earlier Day/Week/Month/Year figures came from CoinGecko historical rate
windows that pre-date most deposits, which is why a 1-day-old position showed "Month +0.18%",
"Year +3.55%" — misleading. All of that is gone.

- **Personal growth, not token history:** `src/lib/staking/inception-growth.ts` computes growth
  from the user's own deposit to now. Invested amount = sum of verified on-chain deposits
  (`depositedSol`, earliest `blockTimeMs`) — the authoritative source — with the saved local
  basis as fallback. Growth % and SOL = live value minus invested. Daily snapshots are filtered
  to strictly after the deposit (no pre-investment history), then the live point is appended, so
  the graph updates every 3 seconds as the balance refreshes.
- **No fake +100%:** a deposit sum that disagrees with the live balance by more than ~25% is
  treated as incomplete on-chain history (missing older transactions or a partial exit) and the
  row shows 0 instead of an invented gain. This is the exact trap that made a 0.18 SOL position
  look like it earned 100% on a 0.09 SOL record.
- **One graph:** `src/components/staking/GrowthChart.tsx` renders a single SVG line per
  investment (deposit -> daily snapshots -> live), with the % and SOL amount as the headline and
  a plain-English caption ("You put in X SOL on DATE · worth Y SOL now"). No APY, no fees, no
  horizons, no earnings detail on the card. Up = green, down = red.
- **Applied to all liquid investments:** /staking (mSOL, JitoSOL, Native) and the liquid panel.
- **Removed:** the CoinGecko rate-history API route, `useLstRateHistory`, `rateGrowthPoints`,
  `GrowthBars`, `GrowthRow`, and the confusing earnings/APY/exit-fee detail from the growth card.
- **Tests:** 14 new (9 in `inception-growth.test.ts`, 5 in `GrowthChart.test.tsx`).

Gates: tsc clean, lint 0 errors/9 pre-existing warnings, 411 passed/12 skipped, build clean.

## Simple real % growth for all stakings - 2026-11-19 (stage 30)

Status: DONE. Non-custodial and read-only — the wallet still signs every transaction.

The user asked for one thing: what % did my staking grow over day / week / month / year,
for every pathway (native, mSOL, JitoSOL), updating automatically — without the earnings,
deposit-basis, stale-record and exit-fee detail that was cluttering the card. That detail is
gone from the growth card: `GrowthRow` gained a `percentOnly` mode that keeps the four bars
and the live balance label and hides everything else. All three rows use it.

- **Liquid staking (mSOL, JitoSOL):** there was no historical rate source in the repo, so
  every bar was locked. `GET /api/liquid-staking/rate-history?provider=marinade|jito` now
  reads CoinGecko `market_chart?vs_currency=sol` — the token's SOL price, i.e. its real
  staking exchange rate — using `msol` and `jito-staked-sol` (note: `marinade-staked-sol`
  404s). It pulls `days=2` (hourly) for a precise 1-day baseline and current rate, and
  `days=365` (daily) for the week/month/year baselines. **Every percentage is measured
  within the same series** (baseline vs. current), so a market premium/discount between
  CoinGecko and the on-chain rate can no longer flip a bar's sign. This is a measured
  change, not a projection and not APY arithmetic.
- **Caching / freshness:** 30-minute server cache (`next: { revalidate: 1800 }` plus an
  in-memory map) and a 30-minute client module cache in `useLstRateHistory()`. A transient
  CoinGecko failure serves the last good cache instead of blanking the bars; only a cold
  failure returns 503, and a missing horizon stays `pending` rather than inventing growth.
  `useLstRateHistory()` loads on mount and refreshes every 30 minutes, so a page left open
  keeps picking up real rate movement automatically; a transient failure keeps the last
  good percentages instead of blanking the bars.
- **Native staking:** no traded rate exists, so these bars still come from the user's own
  daily SOL-balance snapshots (`growth-history.ts` / `realGrowth()`) and stay locked with
  `need Nd` until real history exists.
- `src/lib/staking/rate-growth.ts` + `rate-growth.test.ts` (5 tests) convert the measured
  changes into `GrowthPoint[]` — green for real growth, red for real decline — with the SOL
  label derived from the same percentage.

Verification: production `/staking` returned HTTP 200; both live rate-history endpoints
returned 200 with real baselines and measured % (including genuine negatives, e.g. Day
`-0.63%` mSOL / `-0.36%` JitoSOL at deploy time — shown in red, not silently clamped).
Deployment `dpl_XW1MiQmTkKhru1dmWmr3wuBPiJhz`, READY, aliased to `www.mulocoin.online`.

## Real growth readings replace projections — 2026-11-17

Status: DONE (lib, components, tests, docs). Non-custodial and read-only.

- The day / week / month / year figures the user quoted (`+0.019% / 0.000017211 SOL`, etc.) were
  APY projections: `apy × horizon ÷ 365 × balance`. They are gone from both the `/staking` growth
  card and the liquid position card.
- `src/lib/staking/growth-history.ts` stores **one real SOL-balance snapshot per calendar day**,
  scoped per wallet and pathway (`native`, `marinade`, `jito`) in `solminer:growth-snapshots:v1`.
  The 3-second refresh never adds rows or moves a day's baseline; storage failures leave history
  empty rather than inventing readings.
- `realGrowth()` emits a point as `"real"` only when a snapshot exists at or before the window
  start and the whole window has actually elapsed. Otherwise the point is `"pending"`: zero value,
  no coloured bar, and a visible `need Nd` lock. A deposit made today therefore shows no week,
  month or year number until that much real time has passed.
- Real values are measured as `current live balance − baseline snapshot balance`, with the baseline
  date shown in each bar tooltip. A real decline renders red below the baseline.
- No forecast remains: `projectGrowth`, `breakEvenDays`, `projectEarnings` and `earningsUsd` were
  deleted together with their tests. `earnings.ts` now only exposes `netApyPctForProvider`, shown
  explicitly as the current rate and not a gain. The card header reads "Real gain on deposits";
  exit-fee coverage reports the real shortfall instead of "covered after N days".
- Deposit records are scoped by **wallet AND provider** (stage 22) so two wallets in one browser
  never share a basis. A saved amount >25% away from the live balance is flagged in amber as a
  possible old record or a deposit made with a different wallet — the wording never assumes a
  withdrawal.
- The SOLMINER validator panel no longer renders its "Estimated rewards for $X staked" weekly /
  monthly / annual projection card. (The advisory `estimateRewards` lib and `/api/ai/rewards` remain
  as a documented API, but no projected profit figure is shown in the UI.)
- Tests: `growth-history.test.ts` (8: daily dedupe, invalid balances, all-locked fresh deposit,
  day unlock, month unlock, storage read, real decline), `growth.test.ts` (9 helpers),
  `GrowthBars.test.tsx` (6) and `GrowthRow.test.tsx` (8) cover pending locks, stale basis and
  real exit coverage.
- Gates: `tsc` clean, ESLint 0 errors (9 pre-existing warnings), full suite 374 passed / 12 skipped,
  `npm run build` clean.

---

## Percentage labels + real-data-only — 2026-11-17

Status: DONE (components, hooks, APIs, tests, docs).

- Percentage growth: `GrowthBars` now defaults to a `both` label mode. Each bar carries its
  percentage growth as the primary colour-coded label (green up, red down) with the exact SOL
  profit on the position as a smaller line underneath, so the percentage is visible as the chart
  rises. The `sol` and `pct` modes remain available for single-value callers. Both `/staking`
  growth charts (native/liquid `GrowthRow` and the liquid position card) use the default.
  `GrowthBars.test.tsx` verifies the percentage is a visible label, not just a tooltip.
- No simulations: `src/lib/demo.ts` (all demo figure factories) and the `DEMO_MODE` switch are
  deleted. Every demo branch was removed from `useBuybackVault`, `useBondingCurve`, `useAntiRug`,
  `useCreatorVault`, `useHolders`, `useWhaleAlerts`, `useTrustPack`, `useTokenMetadata`,
  `useSupply`, `useRecentTrades`, `fetchMarketData`, `TradePanel` and `SettingsPageClient`.
  The `source` unions in `src/types` no longer admit `"demo"`, and the Settings page now shows a
  static "Live · mainnet only" badge. `/api/config` and `/api/mulocoin/config` report `demoMode: false`.
- `.env.example` and `README.md` no longer document `NEXT_PUBLIC_DEMO_MODE`.
- Gates: `tsc` clean, ESLint 0 errors, full suite green, `npm run build` clean.

---

## Chart-accuracy agent removed — 2026-11-17

Status: DONE (UI, hooks, API, tests, docs).

- The Chart Accuracy Agent card no longer appears on `/`, `/trade` or `/staking`; it was removed at
  the user's request along with its 3s polling hook, in-app integrity alerts and notification controls.
- Deleted: `src/components/dashboard/ChartAuditCard.tsx`, `src/hooks/useChartAudit.ts`,
  `src/lib/chart-audit/` (telemetry bridge, evaluator, alerts, 15 tests) and `app/api/chart-audit/`.
- Removed the `reportCandleTelemetry()` / `reportStakingTelemetry()` calls from `CandleChartCard` and
  `StakingPageClient`. The underlying 3-second live refresh of market, candles and positions is kept.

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

Status: REMOVED by stage 21 — kept for history only. The projection lib and its 8 tests were
deleted; the card now shows measured snapshots instead.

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

Status: SUPERSEDED by stage 21 — the bars now use measured snapshots, and the break-even day count
was replaced by a real shortfall. Cost-basis storage and the deposit/exit refresh event remain.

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

## Growth bar charts (native vs mSOL vs JitoSOL) — 2026-11-17

Status: SUPERSEDED by stage 21 — the `projectGrowth` lib below was deleted; the bars now render
measured daily snapshots only.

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

## SOLMINER engine (existing, preserved) — Build Status

Last updated: 2026-11-15

### Stage summary (SOLMINER engine)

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

## Stable wallet balances — 2026-11-18

Status: DONE (lib, provider, UI, server, tests). Read-only, non-custodial.

- **Root cause 1 — re-fetch on price ticks:** `WalletConnectionProvider`'s sync
  effect listed the whole `prices` object as a dependency. `PriceProvider`
  replaces that object every 30s, so every price tick restarted the wallet
  poller and set `balancesStatus` back to `"loading"`. USD values are now
  derived from balances + prices with `useMemo`; the effect depends only on the
  connected pubkey and the manual refresh key.
- **Root cause 2 — loading flash on every refresh:** every poll unconditionally
  set `"loading"`, so the dropdown showed "Loading balance..." every 15s even
  with a good reading on screen. `balance-state.ts` now keeps `"ready"` during
  a background refresh; `"loading"` only appears before the first reading for
  a wallet (or after a wallet switch).
- **Root cause 3 — balances disappearing:** a failed poll wrote `null` balances
  and an `"error"` status, so the UI showed `--`. Failed refreshes now keep the
  last good balances and timestamp (stale-while-revalidate); `"error"`/`--` is
  only used when no reading has ever been obtained for that wallet. Balances
  are keyed by wallet pubkey, so switching wallets never shows a stale address's
  numbers.
- **Root cause 4 — unbounded wait:** the client fetch had no timeout or abort,
  so a stalled RPC left "Loading balance..." indefinitely. Requests are now
  aborted after 15s, with an in-flight guard so a superseded poll cannot
  overwrite newer state.
- **Server:** `fetchWalletSnapshot` used to await genesis hash, SOL balance and
  both token-mint lookups serially, with no explicit timeout. They now run in
  `Promise.all` (including per-token-account balance reads), each RPC attempt is
  capped at 5s and the whole snapshot at 12s, so one slow endpoint cannot hold
  up the others.
- **UI:** `WalletButton` prefers a known balance over both "Loading balance..."
  and `--`, regardless of status; the inline header and USD rows follow the
  same rule. No fabricated fallback values — a missing reading is still `--`.

## RPC rate-limit retry storm — 2026-11-18

Status: DONE (server services, adapter connections, test). Read-only, non-custodial.

- A local dev log showed `/api/mulocoin/candles`, `/snapshot`, `/pumpstats`,
  `/trades` and `/trust` taking 45–100s, with hundreds of
  `Server responded with 429 ... Retrying after 500ms delay...` lines.
- The source is `@solana/web3.js`'s built-in transport: it retries an HTTP 429
  five times with 500ms→4s backoff. `getServerConnection()` already wraps every
  call in `resilientFetch` (which rotates all configured endpoints), so a rate
  limit was being retried twice — up to 72 upstream attempts for one call.
- Every `Connection` in the app now sets `disableRetryOnRateLimit: true`, so the
  app's bounded `resilientFetch` / `withRpcRotation` loops are the only retry
  owners. A rate-limited call fails fast instead of hanging the request.
- The earlier `ReferenceError: ChartAuditCard is not defined` in that log was a
  stale hot-reload frame from the card's removal; the current
  `src/components/trading/TradePageClient.tsx` has no such reference and `/trade`
  serves 200.

## Production deployment

- Host: Vercel project `mulocoin-dashboard`, alias `https://www.mulocoin.online`.
- Latest production deployment: `dpl_7seWSjyf5Cpi1ok12rxxLSwysHHm`
  (`mulocoin-dashboard-bv007do3f-herberts-projects-c74116c1.vercel.app`, READY, aliased to
  `www.mulocoin.online`, 2026-11-21). Stage 41: `/verify` now lists seven independent
  sources (Solscan, RugCheck, GMGN, DexScreener, GeckoTerminal, Photon, Bubblemaps),
  derives pool URLs from `MULO_BONDING_CURVE`, and carries a non-endorsement / differing
  score-method disclaimer plus a three-step self-check checklist. Verified live: `/verify`
  HTTP 200 serves the Photon link, the disclaimer and the checklist. Gates: tsc clean,
  lint 0 errors / 7 pre-existing warnings, 442 passed / 12 skipped, build clean.
- Earlier stage 40 record: `dpl_5HyxVnDYZ82eJQV1UMYcCpnn1KMX`
  (`mulocoin-dashboard-bpj1697zc-herberts-projects-c74116c1.vercel.app`, READY, aliased to
  `www.mulocoin.online`, 2026-11-21). Stage 40: `/verify` listed DexScreener,
  GeckoTerminal (real bonding-curve pool) and Bubblemaps (holder map).
- Earlier stage 39 record: `dpl_CUAXkXg3HUtR3seG36PKd3iZXmVE`
  (`mulocoin-dashboard-3s9titzpq-herberts-projects-c74116c1.vercel.app`, READY, aliased to
  `www.mulocoin.online`, 2026-11-21). Stage 39: `/verify` listed DexScreener as a
  third-party chart source using the canonical URL for the real MULO mint.
- Earlier stage 38 record: `dpl_FX61WyKt5phRH7Y4qW9Rh5wU3ZXK`
  (`mulocoin-dashboard-2gv9c2gva-herberts-projects-c74116c1.vercel.app`, READY, aliased to
  `www.mulocoin.online`, 2026-11-21). Stage 38: `/rewards` now explains the actual quest
  rules, caps, signature-only claim flow, locked referrer and graduation-gated treasury
  redemption, plus an explicit "what this is not" list. Verified live after deploy:
  `/rewards` HTTP 200, server HTML contains "How rewards work", all three quest names,
  the 500/10,000/200 rules, the "Sign a message — never a transaction" and "What this is
  not" sections, and the updated meta description; the wallet-disconnected gate still
  renders. Gates: tsc clean, lint 0 errors / 7 pre-existing warnings, 442 passed / 12
  skipped, build clean.
- Previous production deployments in this sequence:
  `dpl_5HyxVnDYZ82eJQV1UMYcCpnn1KMX` (stage 40 GeckoTerminal + Bubblemaps),
  `dpl_CUAXkXg3HUtR3seG36PKd3iZXmVE` (stage 39 DexScreener verify link),
  `dpl_FX61WyKt5phRH7Y4qW9Rh5wU3ZXK` (stage 38 rewards explainer),
  `dpl_FfCvUkZQCNh72SvgmE1SeaQV5y9b` (stage 37 final FAQ wording: intentionally anonymous),
  `dpl_33j4yZa1XX6croAu8Q1JwiX2Gzrj` (stage 37 Learn menu + shortcut, creator nav, first FAQ wording),
  `dpl_EeiGq6crT8WeSwAJ5zYTQS9cAsfh` (stage 36 learning hub + 13 guides),
  `dpl_EszBLvxbvzRYRi5Dhc7JQiAFrMHF` (stage 35 referrals + proof; failed reads never zero),
  `dpl_Ax6QGWUHXuDLKfDJHDnHn7CTYZ1i` (failed reads shown as unavailable, never zero),
  `dpl_9K9h7dX6jeQRhUNqSRFdKFHo3zip`, `dpl_7sYrDDqj28peCgv4iXrum3tiD3Cn`,
  `dpl_DK5DppvCDSmR635ipiYVreFMGLex`, `dpl_3Pi1ABM5PgvjUV1DuLio6EUhQLf8`
  (stage 35 referral program, proof page and rounding fixes).
- Earlier production deployment: `dpl_FYCrkMWtD1Jr5rfUfcFFS7fx2Wn9`
  (`mulocoin-dashboard-53ulopyze-herberts-projects-c74116c1.vercel.app`, READY, aliased to
  `www.mulocoin.online`, 2026-11-19). Stage 29: fast wallet connect — all artificial waits
  removed from `WalletModal`; the real wallet request fires as soon as React commits the
  selection and success is verified from the adapter's authoritative `connected && publicKey`.
  Verified live: `/` and `/staking` HTTP 200, and the new `connect-already` connect path is
  present in the served client bundle. `autoConnect={false}` retained — no background prompt.
- Previous production deployment: `dpl_3MTgYP8gggy3jzHC7kjqA1fiGTNU`
  (`mulocoin-dashboard-9dwdvnynl-herberts-projects-c74116c1.vercel.app`, READY, aliased to
  `www.mulocoin.online`, 2026-11-19). Stage 28: on-chain deposits in the UI + accurate wallet saldo.
  Verified live after deploy for `CjuMwbNp1fR2MKLiSFA1PqJJfYN6My3BkDHaj8zQLQKn`:
  - `/api/liquid-staking/deposits?refresh=1` HTTP 200 with BOTH deposits: Marinade 0.09 SOL →
    0.063429815 mSOL (`rYQ4BBvb…`), Jito 0.09 SOL → 0.068595283 JitoSOL (`SVKZKQ7t…`).
  - `/api/wallet/[address]` HTTP 200: `solBalance: 0.008592202`,
    `marinadeStakedSol: 0.090012693`, `jitoStakedSol: 0.090026084`,
    `liquidStakedSol: 0.180038777`, `totalSol: 0.188630979`.
  - `/api/liquid-staking/position` HTTP 200 for both providers (mSOL/JitoSOL token + SOL values above);
    `/staking` serves HTTP 200.
  - Gates: `tsc` clean, ESLint 0 errors / 9 pre-existing warnings, 406 passed / 12 skipped, `npm run build` clean.
- Previous production deployment: `dpl_GFbxzoFBJRNfUnuDTqy881VrBrXe`
  (`mulocoin-dashboard-wymwmplvi-herberts-projects-c74116c1.vercel.app`, READY, aliased to
  `mulocoin.online` / `www.mulocoin.online`, 2026-11-18). Stage 27 fix. Verified live after deploy:
  - `/api/liquid-staking/position` for `CjuMwbNp1fR2MKLiSFA1PqJJfYN6My3BkDHaj8zQLQKn` returns HTTP 200
    for both providers: mSOL `0.063429815` (≈0.090000 SOL) and JitoSOL `0.068595283` (≈0.090013 SOL).
  - Gates: `tsc` clean, ESLint 0 errors / 9 pre-existing warnings, 391 passed / 12 skipped, `npm run build` clean.
- Previous production deployment: `dpl_9D2iWsp28TGkkU4bmYKTngSLpw9z`
  (`mulocoin-dashboard-kdp8yyber-herberts-projects-c74116c1.vercel.app`, Ready, aliased to
  `mulocoin.online` / `www.mulocoin.online`, 2026-11-18). Verified live:
  - `/trade` HTTP 200 (0.9s), wallet snapshot HTTP 200 (0.6s), 1m candles HTTP 200 (2.2s).
  - Wallet connections are explicit only (`autoConnect={false}`). Diagnostics now include
    `modal-open`, `select-attempt`, `connect-start`, `connect-invoked`, `connect-success` /
    `connect-recovered` / `connect-error` and `adapter-error`, with typed error names and
    stored/detected/selected wallet state.
  - Previous deployments: `dpl_DDayPmPYvujAXyT1bJtrUV4ieiPs` (single in-flight connect),
    `dpl_83LdkR9cLnqrES6t5AkteH7uWsTg` (duplicate 429 retry fix),
    `dpl_5eZMFhLaUuyK8yyv9wvBokMeRoPv` (stable wallet balances).
  - `/api/wallet/7GtSarEHjTJ6RC7L2bYfkNr5SXMBy98Kp7fr971apEPG` returns HTTP 200 with real
    mainnet balances (`solBalance: 0.451727255`, `muloBalance: 4587720.877661`,
    `muvaBalance: 74139728.848345`) in ~0.6–1.1s on warm calls.
  - `/` and `/staking` load in the browser with zero console errors.
  - `/staking` renders "Real growth by horizon"; no "Projected earnings", "Estimated rewards" or
    "Profit growth by horizon" text remains on `/` or `/staking`.
  - `/`, `/trade` and `/staking` no longer render the Chart Accuracy Agent card.
  - `/api/chart-audit` is removed (404). Its card, hook, evaluator, alerts and telemetry are gone;
    the 3-second live refresh of market, candles and positions remains.
  - Prior deployments: `mqoe8rzub-...` (auditor removal) and `nsh6vhu9y-...` (last with the auditor card).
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
