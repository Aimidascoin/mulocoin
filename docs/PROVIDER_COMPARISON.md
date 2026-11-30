# MuloCoin — Provider Comparison: JitoSOL vs mSOL (Stage 2)

**Date:** 2026-11-16
**Status:** Research complete. Marinade (mSOL) shipped as provider #1; JitoSOL shipped as provider #2 (implementation completed 2026-11-16).

All facts below are sourced from official documentation (Jito docs, Marinade docs, official GitHub repos, npm). Nothing is invented. Where a value could not be verified, it is marked `UNVERIFIED`.

---

## 1. At-a-glance

| Dimension | JitoSOL (Jito) | mSOL (Marinade) |
|---|---|---|
| Type | Liquid staking token (SPL) | Liquid staking token (SPL) |
| Reward model | Exchange-rate appreciation (staking + MEV) | Exchange-rate appreciation (staking) |
| Deposit fee | None | None |
| Reward/performance fee | 4% of total rewards (~0.3% of deposited SOL/yr) | 0% (reward_fee = 0 on-chain) |
| Withdrawal fee | 0.1% on direct unstake | 0.2% (20 bps) delayed unstake; 0.03–1.5% instant (liquidity pool) |
| Instant exit | Yes via Jupiter swap (<0.3% slippage) | Yes via liquidity pool (0.03–1.5%) |
| Delayed exit | 1 epoch (~2 days), 0.1% fee | 1–2 epochs, 0.2% fee (mSOL) |
| Devnet support | Yes, but **outdated** pool (v0.6.4, not upgradable) | Yes, **same addresses** as mainnet |
| SDK | `@solana/spl-stake-pool` (Solana Labs) | `@marinade.finance/marinade-ts-sdk` (Marinade) |
| Audits | Quantstamp, Neodyme, Kudelski (SPL program) | Multiple (see security page) + multisig governance (6/13) |
| Extra yield | MEV + priority fees | None extra (pure staking) |
| Liquidity | Deepest LST liquidity on Solana | Liquid, but less than JitoSOL |

---

## 2. Verified on-chain addresses

### JitoSOL (mainnet)
- SPL Stake Pool program: `SPoo1Ku8WFXoNDMHPsrGSTSG1Y47rzgn41SLUNakuHy`
- Stake pool: `Jito4APyf642JPZPx3hGc6WWJ8zPKtRbRs4P815Awbb`
- JitoSOL mint: `J1toso1uCk3RLmjorhTtrVwY9HJ7X8V9yYac6Y7kGCPn`
- Token program: SPL Token (`TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA`)
- Decimals: 9

### JitoSOL (devnet) — CAVEAT
- Program: `DPoo15wWDqpPJJtS2MUZ49aRxqz5ZaaJCJP4z8bLuib`
- Stake pool: `JitoY5pcAxWX6iyP2QdFwTznGb8A99PRCUCVVxB46WZ`
- JitoSOL mint: `J1tos8mqbhdGcF3pgj4PCKyVjzWSURcpLZU7pPGHxSYi`
- **Warning:** devnet deployment is on an outdated (v0.6.4) and non-upgradable version. Devnet testing will not match mainnet behavior. Real verification must happen on mainnet.

### mSOL (mainnet == devnet, same addresses)
- Liquid staking program: `MarBmsSgKXdrN1egZf5sqe1TMai9K1rChYNDJgjq7aD`
- mSOL mint: `mSoLzYCxHdYgdzU16g5QSh3i5K3z3KZK7ytfqcJm7So`
- mSOL auth (PDA): `3JLPCS1qM2zRw3Dp6V4hZnYHd4toMNPkNesXdX9tg6KM`
- Reserve SOL account (PDA): `Du3Ysj1wKbxPKkuPPnvzQLQh8oMSVifs3jGZjJWXFmHN`
- Treasury mSOL account: `B1aLzaNMeFVAyQ6f3XbbUyKcH2YPHu2fqiEagmiF23VR`
- Decimals: 9
- Upgrade authority: Marinade council (3/5) / ecosystem multisig (6/13)

**Advantage (Marinade):** identical addresses on devnet and mainnet → reliable end-to-end testing in our environment, which Jito cannot offer (outdated devnet pool).

---

## 3. Integration interface

### JitoSOL
- SDK: `@solana/spl-stake-pool` (Solana Labs, stable, well-maintained).
- Deposit SOL:
  ```ts
  const { instructions, signers } = await solanaStakePool.depositSol(
    connection, JITO_STAKE_POOL_ADDRESS, userWallet.publicKey, lamports
  );
  ```
- Withdraw (to stake account): `withdrawStake(connection, pool, user, amount, useReserve)`.
- `useReserve: true` → instant SOL via reserve (subject to liquidity); `false` → stake account (requires deactivation).
- Reference implementation: `github.com/jito-foundation/jito-stake-unstake-reference`.
- Stake-deposit-interceptor (for depositing existing stake accounts): program `5TAiuAh3YGDbwjEruC1ZpXTJWdNDS7Ur7VeqNNiHMmGV`, 10-hour cooldown.

### mSOL
- SDK: `@marinade.finance/marinade-ts-sdk` (v6.1.0, Marinade-maintained).
- Deposit SOL:
  ```ts
  const { associatedMSolTokenAccountAddress, transaction } = await marinade.deposit(amountLamports);
  ```
- Liquid unstake (instant): `marinade.liquidUnstake(amountLamports)`.
- Delayed unstake (free-ish, 0.2% on mSOL): `marinade.orderUnstake(...)`.
- Exchange rate: `marinade.getMarinadeState()` → `mSolPrice`.
- Devnet works out of the box (`new Marinade()` defaults to devnet).

---

## 4. Fee comparison

### JitoSOL
- Management fee: 4% of total rewards (staking + MEV), applied after validator commissions. ≈0.3% of deposited SOL per year.
- Withdrawal fee: 0.1% on direct unstake (only if unstaking via Jito interface, not Jupiter swap).
- No deposit fee, no performance fee on principal.
- Validator commissions are already deducted before Jito's fee.

### mSOL
- Deposit fee: none.
- Reward/performance fee: 0% (on-chain `reward_fee = 0`).
- Delayed unstake (mSOL): 0.2% (20 bps) deducted from unstaked amount.
- Instant unstake: no Marinade fee on swap route; liquidity pool route 0.03–1.5% (rises as pool drawn down; 50% treasury / 50% LPs).
- Marinade earns via Stake Auction Market (validators bid for stake), not from staker yield.

**For small investors:** mSOL's 0% reward fee is marginally better for compounding on small balances, but the absolute difference at $5–$50 is cents. Jito's 4%-of-rewards is ~0.3%/yr — negligible at small scale.

---

## 5. $5 feasibility test

Both providers have **no hard on-chain minimum deposit**. The effective minimum is driven by:
- Transaction fee: ~0.000005 SOL (~$0.00035)
- Associated token account (ATA) rent: ~0.00204 SOL (~$0.14) if the user has no existing JitoSOL/mSOL ATA
- Slippage (instant exit only)

At SOL ≈ $71:
- $5 ≈ 0.0704 SOL. ATA rent (0.00204 SOL ≈ $0.145) = ~2.9% of principal. Viable but the fixed rent is material.
- $10 ≈ 0.1408 SOL. ATA rent ≈ 1.45%. Better.
- $3 ≈ 0.0423 SOL. ATA rent ≈ 4.8%. Borderline; not recommended as a default.

**Conclusion:** $5 is technically viable on both providers, but the fixed ATA rent makes sub-$5 deposits uneconomical. The smallest sensible default is $5 (as the master prompt suggests), with a clear breakdown showing the ATA rent and tx fee. If a user has an existing ATA, the rent is already paid and smaller deposits become viable.

**Note:** Jito's instant-unstake reserve is "usually blocked by our chain program in favor of stake" — so instant SOL withdrawal may be unavailable at times; users would need to use Jupiter swap or delayed unstake. This is a liquidity caveat for small investors needing quick exit.

---

## 6. Security

### JitoSOL
- Built on Solana Labs' audited SPL Stake Pool program (Quantstamp, Neodyme, Kudelski audits).
- Upgrade keys owned by a committee of Solana staking ecosystem participants (not Jito alone).
- Jito StakeNet handles validator selection (automatic rebalancing every ~10 epochs).
- 9 audits, billions secured, two full market cycles.
- Non-custodial: user maintains control.

### mSOL
- Own program (`MarBmsSgKXdrN1egZf5sqe1TMai9K1rChYNDJgjq7aD`), open source on GitHub.
- Multisig governance: 6/13 ecosystem multisig (upgrade), 3/5 Marinade council (admin).
- Protected Staking Rewards (PSR) mechanism.
- Stake Auction Market (SAM) for validator bidding.
- Bug bounty program.

Both are well-established. Jito has more audits and deeper liquidity; Marinade has more transparent governance (multisig) and 0% reward fee.

---

## 7. Devnet testability (critical for SOLMINER)

| Provider | Devnet addresses | Testability |
|---|---|---|
| JitoSOL | Different, outdated pool (v0.6.4, non-upgradable) | Poor — devnet behavior ≠ mainnet |
| mSOL | Same as mainnet | Excellent — real end-to-end testing possible |

This is a significant factor: SOLMINER's CI/test environment (and our inability to fund mainnet wallets freely) makes Marinade far more testable.

---

## 8. Recommendation

**Recommended first provider: Marinade (mSOL).**

Justification:
1. **0% reward fee** — better for small investors (the stated target), where every basis point matters.
2. **Devnet parity** — same program/mint addresses on devnet and mainnet, enabling real end-to-end testing in our environment (Jito's devnet pool is outdated and non-upgradable).
3. **Straightforward SDK** — `marinade.deposit(lamports)` returns a ready-to-sign transaction; exchange rate via `getMarinadeState()`.
4. **Transparent governance** — multisig (6/13) upgrade authority, open-source program, public audits.
5. **Instant + delayed unstake** both supported, with clear fee structure.
6. **No deposit minimum** — $5 feasible after ATA rent.

**Trade-offs accepted:**
- Lower liquidity than JitoSOL (instant unstake uses liquidity pool with 0.03–1.5% fee vs Jito's Jupiter swap <0.3%).
- No MEV rewards (lower total yield vs JitoSOL).
- Additional dependency on Marinade-maintained SDK (vs Solana Labs' SPL stake pool).

**Second provider (later):** JitoSOL, once Marinade integration is secure and economically viable. The adapter interface is designed to support multiple providers without rewriting the app. JitoSOL's deeper liquidity and MEV rewards make it the natural second addition for larger investors.

> **Update (2026-11-16):** Both providers are now integrated into SOLMINER. JitoSOL is available as
> provider #2 in the liquid staking tab, with quotes, deposit, position, exit, verification and the
> recommendation comparison. Marinade remains provider #1. See `BUILD_STATUS.md` (Stage 12).

---

## 9. Open items before Stage 3

1. Confirm provider choice (Marinade recommended) — **resolved**: Marinade shipped (provider #1), JitoSOL shipped (provider #2, 2026-11-16).
2. Verify the exact Marinade SDK version to pin (latest stable vs rc). Recommend pinning the latest stable (6.1.0) and testing against devnet. — **resolved**: pinned 6.1.0, devnet-tested.
3. Confirm whether to add a durable DB adapter now (liquid positions need persistence) or reuse the `/tmp` JSON interface initially. Recommendation: reuse the existing interface for Stage 4, add DB adapter in Stage 7/10. — **resolved**: reuse interface (non-durable on serverless).
4. Confirm minimum default investment: $5 (with clear ATA-rent breakdown) — or raise to $10 given the ~3% fixed rent on $5. — **resolved**: default $5, ATA-rent breakdown surfaced in quote; min viable logic in place.

---

## 10. Implementation status — Stage 3+ (JitoSOL integration)

**Shipped 2026-11-16:**

- Provider registry: `src/services/liquid-staking/index.ts` with `getLiquidStakingAdapter(id)`.
- Jito adapter: `src/services/liquid-staking/providers/jito/adapter.ts` (deposit via
  `@solana/spl-stake-pool` `depositSol`, instant/delayed exit via `withdrawSol`/`withdrawStake`,
  rate from stake-pool totals, mainnet + devnet network awareness).
- Marinade adapter: `src/services/liquid-staking/providers/marinade/adapter.ts` (existing).
- Shared interface: `src/lib/liquid-staking/types.ts` (`ProviderAdapter`).
- API: `/api/liquid-staking/{provider,quote,deposit/prepare,deposit/verify,position,exit/quote,exit/prepare,recommend}`
  accept/return per-provider data; `provider` query param / body field selects `marinade|jito`.
- UI: provider selector on the liquid staking tab; labels, quotes, positions, exits and profit
  tracker follow the selected provider.
- Recommendation: `liquidProviders` array with per-provider reward fee, gross/net APY and liquidity.

**Superseded 2026-11-17 — projected earnings and APY break-even (kept for history only; the
projection lib and day-count guidance were removed — see "Real growth readings" below):**

- `src/lib/liquid-staking/earnings.ts` projects a position's +SOL per day / week / month / year and
  its value in 30 days, from `solEquivalent × netApyPct`.
- `src/lib/staking/growth.ts` + `src/components/staking/GrowthBars.tsx` chart day / week / month /
  year profit on the position the user actually holds — native stake accounts, live mSOL and live
  JitoSOL — green for growth and red for decline. Bar heights are square-root scaled so the day bar
  stays visible; printed SOL amounts are exact. Zero balances render an empty state, not a
  per-1-SOL hypothetical.
- Cost basis is stored per provider in the browser (`solminer:liquid:positions`), so mSOL and
  JitoSOL are tracked separately. Legacy single-slot records are adopted only when exactly one
  provider is funded; a full exit clears the record and a partial exit scales the basis.
- Each row prices the provider's delayed exit fee on that position (`exitCostSol`) and states the
  days of yield needed to cover it (`breakEvenDays`), e.g. `0.10% = 0.00009 SOL · covered after
  5.0 days`, or "already covered by yield". A confirmed deposit/exit emits
  `solminer:liquid-updated`, which refreshes the growth card without a page reload.
- Native uses the selected validator's `7.0 × (100 − commission) / 100`; liquid uses the net APY from
  `compareLiquidProviders()` (Jito 7.60% gross − 4% fee ≈ 7.29%; Marinade 7.00% gross, 0% fee ≈ 6.98%).
  These are **static assumptions, not live APY feeds**; only exchange rates are live. The UI labels
  the split as linear and non-compounding, and says "covered by yield" means profits have paid the
  fee, not that exiting is free. Token-account rent is refundable when the account is closed.
- Rewards accrue through the rising exchange rate, so there is nothing to claim — the card states
  this explicitly rather than implying a claimable yield.

**Shipped 2026-11-17 — real growth readings, no projections:**

- The day / week / month / year values are now **measured**, not projected. One real SOL-balance
  snapshot per calendar day is stored per wallet and pathway in `solminer:growth-snapshots:v1`
  (`src/lib/staking/growth-history.ts`); the 3-second refresh never adds rows or moves a baseline.
- A horizon unlocks only when a snapshot exists for it and the whole window has actually elapsed.
  Until then the bar reads `need Nd` with no value — a deposit made today shows no week / month /
  year number until that real time has passed. Real values are `live balance − baseline snapshot`,
  with the baseline date in each tooltip; a real decline renders red.
- Cost basis is stored per **wallet and provider** (`solminer:liquid:wallet-positions:v1`), so two
  wallets in one browser — e.g. jtoSOL on Solflare and mSOL on Jupiter — keep separate "since
  deposit" readings. Old browser records migrate once, only into the wallet that holds each token.
  The amber warning names an old record or a different wallet rather than assuming a withdrawal.
- All APY forecast code is gone (`projectGrowth`, `breakEvenDays`, `projectEarnings`, `earningsUsd`
  and their tests). The APY is displayed as the current rate only. Exit-fee coverage reports the
  real shortfall, and a saved deposit more than 25% away from the live balance is flagged in amber
  as a likely partial withdrawal rather than a market loss.

**Shipped 2026-11-17 — 3s live refresh + percentage labels + real data only:**

- The growth card and the MULO candle chart refresh from live reads every **3 seconds**. The candle
  chart's random-walk generator was removed entirely — an empty feed shows an explicit "no simulated
  data is ever shown" empty state instead of fabricated candles.

- The growth bars now label every rising bar with its percentage growth (green up, red down) as the
  primary value, with the exact SOL profit on the position underneath — so the percentage is visible
  as the chart goes up, while the real SOL figures stay on screen.
- All simulation/demo data paths are gone: the `src/lib/demo.ts` factories and the `DEMO_MODE` switch
  were deleted, every demo branch in the data hooks / market service / trade panel / settings UI was
  removed, and the `source` unions no longer admit `demo`. Every displayed figure is a real Solana
  mainnet read (`demoMode` is always `false`).
- The Chart Accuracy Agent card was removed from `/`, `/trade` and `/staking` at the user's request;
  the 3-second live chart refresh and all real-data reads remain.

**Not shipped (later):** durable position persistence, per-provider admin config, automated
provider-specific alerts, live per-provider APY feeds.

---

## 11. Sources

- Jito docs: https://www.jito.network/docs/jitosol/ (deployed programs, staking integration, FAQs, unstaking overview)
- Jito reference: https://github.com/jito-foundation/jito-stake-unstake-reference
- Marinade docs: https://docs.marinade.finance/ (contracts, fees, SDK, liquid staking)
- Marinade SDK: https://github.com/marinade-finance/marinade-ts-sdk, npm `@marinade.finance/marinade-ts-sdk` (v6.1.0)
- Marinade how-to-integrate: https://github.com/marinade-finance/how-to-integrate-marinade
