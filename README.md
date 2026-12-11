# MuloCoin Dashboard

Community-driven digital asset dashboard for **MuloCoin ($MULO)** on Solana Mainnet Beta.

## Features

- Live token metadata, price, and on-chain market data (Jupiter price feed)
- Bonding curve progress, anti-rug risk engine, creator earnings, and buyback vault cards
- Top holders, whale alerts, and verified trade feed
- Candlestick chart terminal + buy/sell panel with fee/price-impact/min-received/quote-freshness (lightweight-charts v5)
- Price alerts, real-time wallet balances, and portfolio view
- Analytics, community hub, creator dashboard (access-restricted), settings, and legal pages
- Creator Admin (`/admin`) with nonce + ed25519 signature verification (SIWS-style) of the creator wallet
- Real data only — no simulations, demo data, or sample figures anywhere; every figure comes from Solana mainnet

## Getting Started

```bash
npm install
cp .env.example .env.local   # then fill in real values
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

## Environment Variables

Copy `.env.example` to `.env.local`.

| Variable | Purpose | Public? |
| --- | --- | --- |
| `HELIUS_API_KEY` | Helius RPC for on-chain reads | Server-only |
| `PUMPAPI_PARTNER_ADDRESS` | Partner wallet for pump.fun fee (defaults to creator wallet) | Server-only |
| `PUMPAPI_PARTNER_FEE_RATIO` | MuloCoin per-trade fee, fraction of the trade (0 = no fee) | Server-only |
| `PUMPAPI_PARTNER_FEE_FIXED` | Optional fixed SOL fee per prepared trade | Server-only |
| `PUMPAPI_PRIORITY_FEE` | Priority fee (SOL) added to prepared transactions | Server-only |
| `NEXT_PUBLIC_SOLANA_RPC_URL` | Optional custom RPC endpoint | Public |
| `NEXT_PUBLIC_CREATOR_WALLET_ADDRESS` | Creator-authorized wallet for Creator + Admin pages | Public |
| `NEXT_PUBLIC_TWITTER_URL`, `NEXT_PUBLIC_TELEGRAM_URL` | Community links | Public |
| `NEXT_PUBLIC_INFRASTRUCTURE_ATTRIBUTION` | Footer attribution string (default `Trading infrastructure provided by MuloCoin.`) | Public |

- Server-only secrets are never shipped to the client.
- Client components learn trading configuration through `/api/trading/config` only.

## Trading Status

The default provider is the MuloCoin **pump.fun mainnet bonding curve**, serviced through the keyless
pumpapi.io "Local transactions" gateway — wallets sign their own unsigned `VersionedTransaction` server-side,
so no API key or private key touches the server. Market/quote data and the bonding-curve progression (virtual
reserves toward the 85 SOL graduation target) are read directly on-chain.

Buy/sell execution stays **disabled** until mainnet, the pump.fun program, and the MULO market are re-verified
server-side. Every trade path runs through `/api/quote` + `/api/trade/prepare`, which re-verify network, program
ID, market existence, and market activity before returning a serialized transaction. Unverified environments
(`/api/health`, `/api/market`) surface an honest `tradingEnabled: false` instead of fabricating quotes.

MuloCoin income is a **pump.fun partner fee**: set `PUMPAPI_PARTNER_FEE_RATIO` (e.g. `0.005` = 0.5% of each
trade) and it is charged on top of pump.fun's platform fee, with `PUMPAPI_PARTNER_ADDRESS` as the recipient.
The default is zero-fee until you decide otherwise.

## API

| Route | Purpose |
| --- | --- |
| `GET /api/health` | Provider + RPC verification checks and the trading gate |
| `GET /api/market` | Merged pump.fun curve market + Jupiter USD price, trading gateway status |
| `GET /api/market/history` | Candle history (honest `unavailable` until the provider supplies candles) |
| `GET /api/quote` | Fresh server-side quote for a side/amount (validated) |
| `POST /api/trade/prepare` | Refuses until mainnet is verified; otherwise returns serialized tx |
| `GET /api/trades` | Verified trade feed (`/api/mulocoin/trades` alias backend) |
| `GET /api/wallet/[address]` | SOL + MULO balances and token-account check |
| `GET /api/portfolio/[address]` | Balances + market-value USD, honest P/L `unavailable` |
| `GET /api/analytics` | Market snapshot + recent trades + top holders |
| `GET/POST /api/alerts` | Validated alert endpoint (local-mode persistence, no DATABASE_URL) |
| `GET /api/config` | Public token/fee/network config, no secrets |
| `POST /api/admin/nonce` | Issue SIWS challenge for the creator wallet |
| `POST /api/admin/dashboard` | Signature-verified admin read-only dashboard |
| `POST /api/admin/config` | Signature-authorized admin read of on-chain trading parameters |
| `POST /api/admin/audit` | Signature-authorized, read-only administrator action audit feed |
| `POST /api/admin/brief` | Owner Daily Brief (OWNER-BRIEF-1.0): health, funnel, rewards liability, anomalies |
| `POST /api/telemetry/funnel` | Privacy-light aggregate funnel intake (allowlisted counters only, no wallets/IPs) |
| `GET /api/mulocoin/treasury` | Treasury wallet, fee earnings, curve progress, rewards liability + payout feed |
| `POST /api/rewards/nonce` | Issue wallet challenge for rewards claims |
| `GET /api/rewards/balance?address=` | Points balance, daily caps, quest states (`configured:false` until Upstash) |
| `POST /api/rewards/claim` | Signature-verified quest claim (caps enforced, on-chain proof where needed) |
| `GET /api/rewards/redemption?address=` | Graduation gate, rate, redeemable MULO, open redemption |
| `POST /api/rewards/redeem/request` | Debit points, open a pending redemption (post-graduation only) |
| `POST /api/rewards/redeem/pending` | Creator-gated redemption queue |
| `POST /api/rewards/redeem/prepare` | Build the unsigned Token-2022 treasury payout |
| `POST /api/rewards/redeem/submit` | Verify-then-broadcast the signed payout (message-hash bound) |
| `POST /api/rewards/redeem/refund` | Cancel a pending redemption, points back to the wallet |

Admin `/admin` signs the SIWS message with the creator wallet (ed25519, `node:crypto` server verification,
nonce TTL 5 min, single-use).

## Data Honesty

On-chain values come only from verified sources (RPC, Jupiter, configured program IDs).
Anything unavailable renders as **"Data unavailable"** / **"Awaiting on-chain data"** — no fabricated figures.
There is no demo or simulation mode: every figure shown is a real Solana mainnet read.

## Scripts

```bash
npm run dev      # development server
npm run build    # production build
npm run start    # serve production build
npm run lint     # eslint
npm test         # vitest unit tests
```

## Tests

`src/lib/*.test.ts` covers market cap, bonding-curve progression, creator fee, slippage validation,
trading-integration gating, address validation, and formatting.
`src/lib/trading/pumpfun/curve.test.ts` covers the on-chain bonding-curve parser (live mainnet values)
and decimal→percent slippage conversion for the gateway.
`src/lib/security/admin-auth.test.ts` covers nonce issuance, encoding, mismatch, nonce replay, and
signature failures.

## Validator intelligence (SOLMINER engine)

A server-side intelligence layer analyses live Solana mainnet validators, scores them with an
independent versioned methodology (`SOLMINER-SCORE-1.0`), recommends a validator per user profile,
and re-verifies vote-account eligibility on mainnet immediately before a stake is built.

- User panel: `/staking` (`ValidatorIntelligencePanel`)
- Admin panel: `/admin` (`IntelligenceAdminSection`, creator-wallet signature)
- API: `/api/ai/*` — see `API_DOCUMENTATION.md`
- Backend intelligence (owner-only): `docs/BACKEND_INTELLIGENCE.md` — privacy-light funnel aggregates + Owner Daily Brief, invisible to visitors
- Design: `ARCHITECTURE.md`, `SCORING_METHODOLOGY.md`, `DATA_SOURCES.md`, `SECURITY.md`
- Status and known limitations: `BUILD_STATUS.md`

The AI never signs, holds keys, or moves existing stakes; the wallet remains the only signer.
It does not consume third-party scores.

Native delegation note: Solana's protocol minimum delegation is **1 SOL** (SIMD-0490,
`StakeError::InsufficientDelegation` below it). The staking console reads the live minimum from
`getStakeMinimumDelegation()`, validates it before building a transaction, and additionally
requires the stake-account rent reserve (~0.00167 SOL) plus fees. Delegation is verified by
mainnet simulation; the real signature is always the user's.

## Project Structure

- `app/` — Next.js App Router pages and server API routes
- `src/components/` — UI primitives, dashboard widgets, trading terminal, page clients
- `src/hooks/` — wallet + data hooks
- `src/services/` — Helius/Solana server + client services
- `src/lib/` — token config, formatting, trading rules, pure business logic (no demo data)
- `src/types/` — shared TypeScript contracts

## Growth & discovery

- `docs/GOOGLE_READINESS.md` — live technical SEO audit and the human steps left in Google
- `docs/GOOGLE_ADS_PACK.md` — ready-to-publish campaign keywords and copy (nothing is live)
- `docs/TESTING.md` — test layers and the manual wallet runbook
- `docs/OBSERVABILITY.md` — logs, alerts and health monitoring
- `docs/SECURITY_REVIEW_SCOPE.md` — scope and threat model for an outside reviewer