# MuloCoin 30-Day Growth Plan (income-first)

Principle: at current scale, income is a downstream effect of two numbers —
**curve SOL** and **holder count**. Everything below exists to move those.
Tooling (monitors, premium gating, MUVA) is deferred until they move.

## Baseline (live, 2026-12-15)

| Metric | Value | Source |
|---|---|---|
| Curve progress | 0.22 / 85 SOL (0.26%) | `/api/mulocoin/snapshot` |
| Holders | 4 | snapshot |
| Confirmed trades | 24 | snapshot |
| RugCheck | 100/100, 0 risks | snapshot |
| Creator wallet | 7,029,929 MULO = 70% of circulating (0.7% of 1B total; rest locked in curve/reserve) | `/api/mulocoin/treasury` |
| Fee earnings wallet | 0.011 SOL (buyback threshold is 0.1 SOL — not reached) | treasury endpoint |
| Rewards pool used today | 100 / 10,000 pts | treasury endpoint |

Re-pull the snapshot API at the start of every week and record the same
five numbers. That table is the whole scoreboard.

## Milestones (stretch targets, not promises)

| Week | Holders | Curve SOL | Meaning |
|---|---|---|---|
| Start | 4 | 0.22 | — |
| 1 | 15 | ≥1 SOL | first real community buys |
| 2 | 30 | ≥2.5 SOL | quest contest + referral push working |
| 3 | 50 | ≥5 SOL | DexScreener may auto-index the pair |
| 4 | 75–100 | ≥8–10 SOL | revisit Pro/intelligence gating |

Honesty note: graduation needs **85 SOL of net curve inflow** (~$4.8k at a
~$56 SOL price). 10 SOL in month one is real progress, not graduation.
Never market these targets as guaranteed outcomes.

## Assets already built — use them, build nothing new

- **Rewards quests** (`src/lib/rewards/quests.ts`): First buy 300 pts
  (once, tx-verified), Daily check-in 100 pts/day, Hold 100K MULO 150
  pts/day, Referral 200 pts to the referrer. Caps: 500/wallet/day,
  10,000/day pool. Points redeemable 1:1 for MULO **only after
  graduation** — say exactly that in every post; never imply cash value.
- **Trust Receipt** (`/trust-receipt`) + share/progress cards: weekly
  screenshot posts.
- **Learn hub** (`/learn`): rotate one guide per day. (The 60s explainer
  video was removed from the site and repo at the owner's request.)
- **Verify page** (`/verify`): the only link to share for contract checks.
- **Live snapshot** (`/api/mulocoin/snapshot`): source of every number
  posted publicly. Post only numbers pulled that day.

## Weekly cadence

- **Mon** — Trust post: fresh Trust Receipt screenshot + RugCheck 100 +
  authorities renounced. One link: /verify.
- **Tue** — Learn post: one /learn guide (rotate all 17), link the video.
- **Wed** — Rewards push: First-buy quest (300 pts) + referral (200 pts).
  Hero mechanic for holder growth; verify-tx requirement keeps it real.
- **Thu** — Proof thread: curve/holders/trades numbers from the snapshot,
  Solscan links. No price predictions, ever.
- **Fri** — Milestone update: week-over-week curve SOL + holder delta,
  top quest earners (by points, from admin brief — never
  publish wallet balances without consent).
- **Weekend** — Telegram/Discord AMA or voice chat; answer wallet CA
  questions using /verify. Seed-phrase scammers get banned on sight.

## Contest framing (uses existing quests only, $0 new spend)

"First 100 Holders" sprint: the quests *are* the contest — first-buy and
referral points reward the exact actions growth needs (new buyers, invites).
Publish standings by points earned (opt-in). Optional owner-funded SOL
prize is a separate, explicit decision (treasury holds ~0.2 SOL today —
do not promise prizes the treasury cannot cover).

## Paid promotion rules (if used)

- Pay fixed SOL fees, disclosed in the post ("paid promotion"). No token
  dump deals, no guaranteed-return language, no price targets.
- Contract address only ever from /verify; creators must link it, not paste
  a lookalike.
- Never buy fake engagement, fake reviews, or wash trades. Besides being
  manipulation, fake signals are exactly what make AI search label a token
  a scam — the thing Phase A of the trust work just fixed.

## Measurement & kill criteria

Weekly, record: holders, curve SOL, confirmed trades, fee-wallet SOL,
rewards pool used, Pro unlocks (admin brief). Decisions:

- Holders ≥15 by week 1 → continue cadence; consider DexScreener claim
  when the pair index appears (check search API weekly).
- Holders <15 after 2 weeks of daily activity → channel/message problem:
  change angle (more learn/video content, community raids with disclosure),
  do not spend more on tooling.
- Curve ≥10 SOL and holders ≥100 → revisit intelligence monitor + SOLMINER
  Pro gating (see strategy discussion; those only pay once humans exist).

## Explicitly deferred

MUVA launch push, AI intelligence engine, premium upsell work, CoinGecko
reapplication (post-graduation). Each returns when the scoreboard above
shows an audience to monetize or protect.
