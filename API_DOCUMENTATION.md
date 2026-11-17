# SOLMINER AI — API Documentation

Base path: `/api/ai`. All routes run on the Node.js runtime and are dynamic.
Responses use `{ success: boolean, data: T | null, error?: string }`.

Public-chain data only. No endpoint accepts a private key.

---

## GET `/api/ai/recommendation`

Returns a personalised validator recommendation built from live mainnet data.

Query:

| Param | Values | Default |
|---|---|---|
| `profile` | `CONSERVATIVE`, `BALANCED`, `REWARD_FOCUSED`, `DECENTRALISATION_FOCUSED` | `BALANCED` |
| `force` | `1` bypasses the 45-second live cache | off |

Response `data`:

```jsonc
{
  "profile": "BALANCED",
  "methodologyVersion": "SOLMINER-SCORE-1.0",
  "generatedAt": 1700000000000,
  "primary": {
    "validator": {
      "votePubkey": "…", "nodePubkey": "…", "name": "…",
      "commission": 5, "activatedStakeLamports": 123, "delinquent": false
    },
    "score": {
      "total": 84.2,
      "confidence": "HIGH",
      "risk": "LOW",
      "breakdown": {
        "reliability": 24.9, "voting": 19.8, "rewards": 18.6,
        "commission": 12.8, "consistency": 6.0,
        "decentralisation": 3.1, "operational": 5.0
      },
      "inputs": {
        "uptimePct": 99.9, "skipRatePct": 0.6,
        "grossApyPct": 7.0, "netApyPct": 6.65
      }
    },
    "profileScore": 84.2,
    "reasons": ["…"]
  },
  "alternatives": [ /* up to 2 candidates */ ],
  "comparison": [ /* up to 3 candidates */ ],
  "explanation": "…",
  "meta": {
    "validatorsAnalysed": 812,
    "eligible": 745,
    "dataSource": "rpc+stakewiz",
    "stale": false
  },
  "warnings": [],
  "historyCoverage": 0.12
}
```

Errors: `503` when live data cannot be loaded; `primary` is `null` when no
validator is eligible.

---

## GET `/api/ai/validators`

Scored validator list and named rankings.

Query:

| Param | Meaning | Default |
|---|---|---|
| `limit` | rows returned | 50 |
| `all` | `1` returns every analysed validator | off |
| `force` | `1` bypasses the live cache | off |

Row fields: `votePubkey`, `nodePubkey`, `name`, `commission`,
`activatedStakeLamports`, `delinquent`, `uptimePct`, `skipRatePct`, `netApyPct`,
`score`, `confidence`, `risk`, `breakdown`, `methodologyVersion`, `eligible`.

`data.rankings` contains `best_overall`, `best_reliability`,
`best_net_rewards`, `best_consistency`, `best_decentralisation`,
`best_zero_commission`.

Cache-Control: `s-maxage=30`.

---

## POST `/api/ai/eligibility`

Independently re-verifies a vote account against Solana mainnet. This is the
mandatory pre-staking gate.

Body:

```json
{ "votePubkey": "…", "expectedVotePubkey": "…" }
```

`expectedVotePubkey` is optional; when provided it must equal `votePubkey`.

Response `data`:

```json
{
  "verified": true,
  "network": "solana-mainnet",
  "votePubkey": "…",
  "validator_identity": "…",
  "eligible_for_delegation": true,
  "commission": 5,
  "delinquent": false,
  "verification_timestamp": "2026-11-15T00:00:00.000Z",
  "reason": null
}
```

`success` mirrors `verified`. On failure, `reason` explains the cause. A
`400` is returned for malformed input and `503` when the RPC read fails. The
staking UI aborts on any non-verified result.

---

## GET `/api/ai/rewards`

Pure reward estimation.

Query:

| Param | Default |
|---|---|
| `amountSol` | 0 |
| `grossApyPct` | 7 |
| `commissionPct` | 0 |
| `solPriceUsd` | none |

Response `data`:

```json
{
  "amountSol": 1,
  "netApyPct": 6.65,
  "grossApyPct": 7,
  "solPriceUsd": 200,
  "weekly": { "sol": 0.001278, "usd": 0.26 },
  "monthly": { "sol": 0.00554, "usd": 1.11 },
  "annual": { "sol": 0.0665, "usd": 13.3 },
  "disclaimer": "Staking rewards are variable and are not guaranteed. …"
}
```

`400` when `amountSol` is negative or above 1,000,000.

---

## GET `/api/ai/history`

Stored snapshots for historical analysis.

Query:

| Param | Meaning | Default |
|---|---|---|
| `votePubkey` | filter to one validator | all |
| `days` | window, clamped to 365 | 30 |

Response: `{ days, history: ValidatorSnapshot[] }`.

---

## GET `/api/ai/monitor`

Returns monitoring status: store counts, last run, recent alerts,
`criticalAlerts` and `warningAlerts`.

`?run=1` performs a run only with `Authorization: Bearer $CRON_SECRET`;
otherwise `403`.

## POST `/api/ai/monitor`

Performs a monitoring run. Requires administrator wallet credentials:

```json
{ "address": "…", "nonce": "…", "signature": "…" }
```

Returns a `MonitoringSummary`:

```json
{
  "ranAt": 1700000000000,
  "validators": 812,
  "snapshotsAdded": 812,
  "alerts": [],
  "source": "rpc+stakewiz",
  "warnings": [],
  "eligible": 745,
  "averageScore": 58.4
}
```

`alerts` only contains changes since the previous stored snapshot (new
delinquency, recovery, newly failed eligibility, commission/skip/score/stake
movements, stale evidence). A first observation records snapshots and returns an
empty `alerts` array rather than one alert per delinquent validator.

---

## GET `/api/ai/cron`

Scheduled entry point used by `vercel.json`.

- Requires `Authorization: Bearer $CRON_SECRET`.
- `503` when `CRON_SECRET` is not configured.
- `401` on a wrong or missing secret.
- Returns the same `MonitoringSummary` as the POST monitor route.

---

## POST `/api/ai/admin`

Administrator intelligence dashboard feed. Requires the creator wallet to sign
a challenge from `/api/admin/nonce`.

Body: `{ address, nonce, signature }`.

Response `data`:

```jsonc
{
  "summary": {
    "monitored": 812, "analysed": 812, "eligible": 745, "ineligible": 67,
    "averageScore": 58.4, "historyCoverage": 0.12,
    "lastFetchedAt": 1700000000000, "source": "rpc+stakewiz",
    "stale": false, "deteriorating": 3,
    "methodologyVersion": "SOLMINER-SCORE-1.0",
    "networkStakeLamports": 400000000000000
  },
  "topValidators": [ /* 10 rows with breakdown */ ],
  "rankings": { /* named rankings */ },
  "monitoring": { /* store status + alerts + source health */ },
  "recommendations": [ /* 25 most recent */ ],
  "warnings": []
}
```

`GET` returns `405`; missing credentials `400`; invalid signature `403`;
upstream failure `503`.

## Client usage notes

- The staking panel calls `recommendation` on profile change and `eligibility`
  before selection and again before delegation.
- The staking console reads `getStakeMinimumDelegation()` from the cluster and
  refuses to build a transaction below it (1 SOL on mainnet today), so the API
  is only reached for stakes the chain will actually accept.
- All AI routes are server-only; the browser never receives RPC credentials.
- `Cache-Control` on public routes is short-lived; eligibility is always fresh.

---

## Liquid Staking API (provider-agnostic)

Base path: `/api/liquid-staking`. Two providers are supported through a shared
adapter interface: Marinade (mSOL) and Jito (JitoSOL).

### GET `/api/liquid-staking/provider`

Query: `network` (`mainnet-beta` default, `devnet`), `provider` (`marinade` default, `jito`).

Response `data`:

```jsonc
{
  "provider": {
    "id": "marinade" | "jito",
    "name": "Marinade Finance" | "Jito",
    "tokenSymbol": "mSOL" | "JitoSOL",
    "tokenMint": "…",
    "programId": "…",
    "network": "mainnet-beta",
    "status": "operational",
    "rewardFeePct": 0 | 4,
    "withdrawalFeePct": 0.2 | 0.1,
    "instantUnstakeFeeRangePct": [0.03, 1.5] | [0.03, 0.3],
    "decimals": 9,
    "website": "…",
    "docs": "…"
  },
  "exchangeRate": { "mSolPerSol": 1.4, "solPerMSol": 0.71, "lastUpdated": 1760000000000 },
  "minDepositSol": 0.01
}
```

### GET `/api/liquid-staking/compare`

Query: `network` (`mainnet-beta` default, `devnet`), `amountSol` (optional, used in the headline).

Reads both providers' live on-chain rates and verified fees in one call and scores them 0–100.
Weights: reward fee 45%, delayed exit 20%, instant exit 20%, liquidity 15%. A provider whose
adapter fails is returned under `unavailable`, never scored with a default.

Response `data`:

```jsonc
{
  "network": "mainnet-beta",
  "amountSol": 0.05,
  "recommended": { "id": "marinade", "score": 81.3, "isRecommended": true, "…": "…" },
  "providers": [
    {
      "id": "marinade",
      "name": "Marinade Finance",
      "tokenSymbol": "mSOL",
      "score": 81.3,
      "breakdown": { "rewardFee": 100, "delayedExit": 80, "instantExit": 49, "liquidity": 70 },
      "weights": { "rewardFee": 45, "delayedExit": 20, "instantExit": 20, "liquidity": 15 },
      "rateSolPerToken": 1.4187,
      "rewardFeePct": 0,
      "withdrawalFeePct": 0.2,
      "instantUnstakeFeeRangePct": [0.03, 1.5],
      "liquidity": "good",
      "exitRoute": "in-console instant + delayed",
      "status": "operational",
      "isRecommended": true
    }
  ],
  "margin": 21.5,
  "headline": "Recommendation for 0.050 SOL: …",
  "unavailable": [],
  "lastUpdated": 1794936072243,
  "dataSource": "on-chain stake pool account (totalLamports / poolTokenSupply)"
}
```

### POST `/api/liquid-staking/quote`

Body: `{ "amountSol": number, "network": "mainnet-beta" | "devnet", "provider": "marinade" | "jito" }`

Response `data`: quote with `estimatedTokenOutput`, `ataRentSol`, `txFeeSol`, `totalCostSol`,
`netInvestedSol`, `minViableSol`, `lastUpdated`.

### POST `/api/liquid-staking/deposit/prepare`

Body: `{ "amountSol": number, "wallet": "base58", "network": "…", "provider": "marinade" | "jito" }`

Returns `{ transaction: "<base64>", signers: string[], estimatedTokenOutput, exchangeRate, lastUpdated }`.
The client deserializes, sets fee payer and recent blockhash, signs via the wallet, then calls
`/api/liquid-staking/deposit/verify` with the signature.

### POST `/api/liquid-staking/deposit/verify`

Body: `{ "signature": "<sig>", "wallet": "base58", "network": "…", "provider": "marinade" | "jito" }`

### GET `/api/liquid-staking/position`

Query: `wallet`, `network`, `provider`.

### POST `/api/liquid-staking/exit/quote`

Body: `{ "wallet": "base58", "tokenAmount": number, "method": "instant" | "delayed", "network": "…", "provider": "marinade" | "jito" }`

### POST `/api/liquid-staking/exit/prepare`

Body: `{ "wallet": "base58", "tokenAmount": number, "method": "instant" | "delayed", "network": "…", "provider": "marinade" | "jito" }`

Returns `{ method, transaction: "<base64>", signers: string[], estimatedSolOutput, lastUpdated }`.

### POST `/api/liquid-staking/recommend`

Body: `{ "amountSol": number, "solPriceUsd": number, "preferences": string[], "nativeApyPct": number, "liquidApyPct": number, "hasExistingLiquidAta": boolean }`

Returns the staking recommendation plus `liquidProviders: [{ id, name, tokenSymbol, rewardFeePct, grossApyPct, netApyPct, liquidity }]`.

Notes:

- All routes are non-custodial: prepared transactions are returned unsigned (or partially signed
  with pool-internal authorities) and signing always happens in the user's wallet.
- Default provider is `marinade`; pass `provider: "jito"` for JitoSOL flows.
- Jito devnet addresses are outdated (v0.6.4); devnet testing is advisory only. Mainnet paths are live.

---

## GET `/api/chart-audit` (chart-accuracy agent)

Query: `wallet` (optional base58), `network` (`mainnet-beta` | `devnet`, default `mainnet-beta`),
`interval` (one of the candle intervals, default `1m`), `stake` (optional comma-separated stake
account pubkeys the growth chart drew, max 20). Node runtime, `dynamic = force-dynamic`,
`Cache-Control: no-store`. When `stake` is supplied, native stake is re-read with
`getMultipleAccountsInfo` on exactly those pubkeys (~0.7s warm) instead of a full
`getParsedProgramAccounts` scan (8–21s); when it is absent, the native balance is left out of the
cross-check rather than guessed.

Returns `{ success: true, data: { checkedAt, demoMode, market, candles, positions } }`:

- `demoMode: boolean` — always `false`; there is no simulation switch in the app (real mainnet data
  only). Retained as the auditor's defensive provenance check: any `true` or a `demo` feed source
  is a critical failure.
- `market: { status, source, priceSol, priceUsd, updatedAt } | null` — a fresh call to the same
  public market source `/api/market` uses. `source` is `pumpfun` / `jupiter` / `coingecko` / `none`.
- `candles: { status, source, interval, intervalSec, count, lastTime, lastClose } | null` — a fresh
  `fetchCandles()` read (not the CDN-cached HTTP response). `source` is `onchain` / `none`.
- `positions: { source, fetchedAt, balances } | null` — only when a valid `wallet` is supplied.
  `balances` maps `marinade`, `jito`, `native` to SOL equivalents from the live adapters and stake
  accounts. `native` is populated only when valid `stake` pubkeys are supplied. Failed provider reads
  are omitted rather than reported as zero.

This is an **independent second opinion**: the client polls it every 3 seconds and compares the
result with what the charts actually draw (`src/lib/chart-audit/telemetry.ts`). Grading lives in the
pure `evaluateChartAudit()` function; alerts fire once on state entry. The endpoint is read-only and
never signs or moves funds.
