# Month 2 — Sustainable Cadence, Conditional Branches, Graduation Countdown

Entry gate: complete the Week 4 retro decision matrix first
(`docs/WEEK4_POSTS.md`, Day 3). This month runs at **2 posts/week** —
sustainable beats daily-and-burned-out. Numbers refreshed same-day from
https://www.mulocoin.online/api/mulocoin/snapshot and
https://www.mulocoin.online/api/mulocoin/treasury.

Baseline at writing (2026-12-15): **4 holders · 0.222 SOL curve (0.26%) ·
remaining to graduation 84.778 SOL · fee wallet 0.011 SOL ·
DexScreener 0 pairs**.

## Core cadence (all branches)

- **Tuesday — Proof/learn post.** Rotate: trust receipt, one /learn guide,
  one explainer from the Week 1–4 docs, share-card milestone.
- **Friday — Progress post.** Holders, curve SOL, % and SOL remaining to
  85, trades, fee wallet vs 0.1 SOL buyback threshold, pool used.
  Same source links every time. This Friday habit is the brand.
- Weekend: community presence only (replies, AMA follow-ups), no scheduled
  promotional posts.

Friday template:
> $MULO Friday progress:
> 👥 Holders: ##
> 🌊 Curve: ## SOL / 85 SOL (##%) — ## SOL remaining
> 🔁 Trades: ##
> 💰 Fee wallet: ## SOL (buyback threshold 0.1 SOL)
> Live sources: https://www.mulocoin.online/analytics
> On-chain proof, not promises. Not financial advice.

## Branch A — Momentum (holders ≥50, curve ≥5 SOL at retro)

- Add one milestone post per crossing (templates in `docs/WEEK3_POSTS.md`).
- Claim DexScreener profile the week a pair indexes (steps +
  announcement template in `docs/WEEK2_POSTS.md`).
- Start designing (not yet building) Pro gating for MULO whale/trust
  alerts behind the existing SOLMINER Pro `minStakeSol` entitlement;
  revisit the aiohttp monitor design only now that event volume exists.
- Monthly Spaces/AMA continues.

## Branch B — Middle (15–49 holders)

- Keep core cadence; add ONE experiment per month, measured:
  - Week 5: weekly X Space (agenda in Week 3 doc)
  - Week 6: holder spotlight thread (opt-in handles, quest points only)
  - Week 7: "verify with me" live walkthrough post (Solscan + RugCheck screens)
  - Week 8: graduation explainer push (guide + countdown numbers)
- Kill any experiment with zero replies/joins after 2 tries; keep what
  produced holders, not likes.

## Branch C — Stall (<15 holders after daily posting in month 1)

Stop spending on promotion. Diagnose in this order:
1. Landing friction: does a first-time phone visitor reach the buy widget
   and understand trust facts in under 10 seconds? (Use the funnel
   telemetry in the Owner Brief; watch your own site on mobile.)
2. Message: swap the headline angle for 2 weeks — product/tool-led
   ("free trust receipt + staking learn hub") vs token-led — keep the
   better converter.
3. Channels: post where Solana memecoin buyers actually are (Spaces,
   Telegram groups with disclosure), not only owned channels.
4. Only then revisit paid micro-KOLs (disclosed, fixed SOL, no promises).

## Graduation countdown kit (10 → 85 SOL stretch, all branches)

Remaining SOL = `85 − curveSol` from the snapshot API. Post at each
crossing; never predict the date or a price.

**10 SOL (≈12%):**
> Road to 10 SOL: reached 🎯 Curve ## SOL / 85 SOL (##%), ## SOL remaining.
> Next milestone: 25% = 21.25 SOL (## SOL to go).
> Migration at 85 SOL is automatic; price is never guaranteed.
> Progress: https://www.mulocoin.online/analytics

**25% (21.25 SOL):**
> Quarter way 🎓 $MULO curve at ## SOL (25% of 85).
> At graduation liquidity migrates to PumpSwap automatically (LP burned per the pump.fun model on our tokenomics page).
> Explainer: https://www.mulocoin.online/learn/pumpfun-graduation-pumpswap
> Remaining: ## SOL of net inflow. Verify everything: /verify

**50% (42.5 SOL):**
> Halfway to graduation: ## SOL / 85 SOL.
> ## SOL remaining of net buying. Sells move it backwards too — that's the curve working as designed.
> Live counter: https://www.mulocoin.online/analytics

**75% (63.75 SOL):**
> 3/4 there: ## SOL / 85 SOL. ## SOL remaining.
> Rewards points become redeemable for $MULO only after graduation flips — caps still apply (10,000 pts/day pool).
> https://www.mulocoin.online/rewards

**90% (76.5 SOL):**
> 90% 🎓 ## SOL / 85 SOL — ## SOL remaining.
> When it flips: PumpSwap migration, rewards redemption opens, trading continues with aggregator pricing.
> Final stretch posts will be numbers-only. No hype countdowns, no price calls.

**Graduation day:**
> $MULO has graduated 🎓
> Curve reached 85 SOL and liquidity migrated to a public PumpSwap pool.
> LP treatment: [state exactly what the tokenomics page says at the time]
> Rewards redemption: now open within daily caps — https://www.mulocoin.online/rewards
> Post-graduation risk is unchanged: volatility and thin depth can still hurt. Verify the contract: /verify
> Thank you to every holder who verified first. 💛

## Month-2 retro (end of week 8)

Repeat the Week 4 matrix with Month-2-end snapshot values. Gate to
Month 3 branches:
- Branch A conditions → build Pro-gated alerts design + DexScreener claim
  (if indexed) + CoinGecko reapplication check.
- Branch B → continue experiments, graduate the best one to weekly.
- Branch C → landing/message pivot becomes the engineering priority
  (code work), promotion spend stays at $0.

## DexScreener weekly recheck (unchanged)

https://api.dexscreener.com/latest/dex/search?q=CrW8SUAiL7hvCTkKL4esWyTE5XiqANZZo5sW3GXQpump
— still 0 pairs at writing.

## Rules (unchanged)

Same-day API numbers only. No predictions/guarantees. Paid posts disclosed.
Contract only via /verify. Risk language on buy-related posts.
