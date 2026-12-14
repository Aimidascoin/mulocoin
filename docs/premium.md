# SOLMINER Pro (premium AI) — v1

Owner decision (2026-12-12): **stake-or-hold access, rankings+history
gated, moderate threshold.** The single recommended validator (and named
best picks) stay free forever; depth is the premium surface.

## Access model

A connected wallet qualifies when EITHER leg passes (checked server-side
at unlock time):

- **Stake:** native delegated SOL + liquid (mSOL/JitoSOL) SOL equivalent
  via MuloCoin positions ≥ `PREMIUM_MIN_STAKE_SOL` (default **1 SOL**).
- **Hold:** total MULO across the wallet's token accounts ≥
  `PREMIUM_MIN_MULO_HOLD` (default **100,000 MULO**).

Both thresholds are env-tunable (`src/lib/premium/config.ts`); invalid
values fall back to defaults.

## Auth flow (mirrors the rewards challenge pattern)

1. `POST /api/ai/premium/challenge {wallet}` → 10-minute sign-to-prove
   challenge (`MuloCoin SOLMINER Pro` message, HMAC nonce token).
2. Wallet signs the message; `POST /api/ai/premium/verify
   {wallet, challenge, signature}` (hex or base64) verifies Ed25519,
   re-checks eligibility, and mints a **24h entitlement token**
   (HMAC, domain-separated purpose). Ineligible wallets get their current
   legs back (`stakeSol`, `muloBalance`, thresholds) to show progress.
3. `GET /api/ai/premium/status?wallet=` + `Authorization: Bearer <token>`
   validates signature/expiry/wallet-match for session resume.

Secrets: `PREMIUM_AUTH_SECRET` (falls back to
`REWARDS_CHALLENGE_SECRET`, then the Helius-derived fallback, mirroring
rewards). Nonces are stateless within their 10-minute window — a replay
could only re-mint access for the same already-entitled wallet.

## Gating behaviour

| Endpoint | Free | Pro (valid token) |
|---|---|---|
| `GET /api/ai/recommendation` | Single recommendation + alternatives (candidate history stripped) | Same + embedded candidate history |
| `GET /api/ai/validators` | Top 10 rows teaser, `premiumRequired: true` | Full rows (`?all=1`) / `?limit=` |
| `GET /api/ai/history` | Per-validator: last 7 days; bulk export: Pro only (403) | Requested window (≤365d) / bulk |
| `GET/POST /api/ai/premium/watchlist` | 403 `premiumRequired` | Per-wallet watchlist (≤25 validators, Redis) |
| `GET /api/ai/premium/alerts` | 403 `premiumRequired` | Monitoring alerts filtered to watchlist |
| `GET/POST/DELETE /api/ai/premium/webhook` | 403 `premiumRequired` | Own Discord webhook (write-only, never echoed) |
| `POST /api/ai/premium/webhook/test` | 403 `premiumRequired` | Sends a test message to the stored webhook |
| `GET /api/ai/premium/progress` | Public | Stake+hold legs vs thresholds (public chain data) |

Entitled responses are `private, no-store`; free responses keep the
existing short CDN cache. The staking page panel (`PremiumPanel`) owns
the unlock flow, a rankings table with expandable per-validator history
sparklines (free callers automatically receive the clamped window), and —
for Pro wallets — watchlist stars with an in-app alerts feed plus optional
delivery of critical/warning alerts to the wallet's own Discord webhook
(batched once per daily run, testable on demand, and webhook saves
immediately digest matching alerts from the last 7 days; email remains
future work).

## Abuse / fairness notes

- Entitlement is per-wallet and non-transferable; Sybil cost is the
  threshold itself. Balance/stake volatility inside the 24h token window
  is accepted in v1; re-verification is one signature.
- Gating is depth, not safety: free users keep the recommendation, named
  bests, scores and the top-10 teaser.
- The Owner Daily Brief and all admin surfaces are never premium-gated.
