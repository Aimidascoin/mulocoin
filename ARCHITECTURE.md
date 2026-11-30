# MuloCoin — SOLMINER Validator Intelligence Architecture

> This document describes the SOLMINER engine inside the MuloCoin Dashboard
> (`www.mulocoin.online`), not a separate product.

## Overview

SOLMINER is the validator-intelligence engine of the MuloCoin staking console.
It keeps the existing staking console and wallet flow and adds:

1. a live validator data engine,
2. a deterministic, versioned scoring engine,
3. a ranking and personalised recommendation engine,
4. a historical intelligence store,
5. independent mainnet eligibility verification,
6. continuous monitoring and alerts,
7. user and administrator interfaces.

The design is intentionally layered so the analysis engine is pure and
testable, while network and persistence concerns stay in server-only modules.

```
Browser (client components)
  ├─ /staking  ValidatorIntelligencePanel ──► /api/ai/recommendation
  │                                        └► /api/ai/eligibility  (before delegate)
  └─ /admin    IntelligenceAdminSection   ──► /api/ai/admin   (wallet signature)
                                           └► /api/ai/monitor (wallet signature)

Next.js API routes (runtime = nodejs)
  ├─ recommendation-service ──► data-source (RPC + Stakewiz) + history-store
  ├─ monitoring-service ─────► data-source + history-store
  └─ eligibility ────────────► data-source (fresh single-account read)

Pure engine (no I/O)
  └─ lib/intelligence: types, scoring, ranking, rewards, eligibility
```

## Layer responsibilities

### `src/lib/intelligence` (pure)

- `types.ts` — shared data contracts, score weights, methodology version.
- `scoring.ts` — the seven-category SOLMINER score, confidence and risk.
- `ranking.ts` — profile re-weighting, recommendation construction, named
  rankings, recommendation eligibility guard.
- `rewards.ts` — weekly/monthly/annual reward estimates.
- `eligibility.ts` — the deterministic eligibility policy.

Rules:

- No network calls, no filesystem, no environment access.
- Same input ⇒ same output. Nothing is randomly generated.
- Missing evidence lowers confidence; it is never replaced with invented data.
- Third-party scores are never imported or blended. Only raw evidence fields
  (uptime, skip rate, estimated APY, Jito flags) are accepted.

### `src/services/validator-intelligence` (server only)

- `data-source.ts` — reads `getVoteAccounts()` through the existing RPC
  connection, optionally enriches from Stakewiz, detects the cluster, and
  exposes `fetchVoteAccountEvidence()` for eligibility.
- `recommendation-service.ts` — combines live data with stored history, builds
  recommendations, records them, and verifies eligibility.
- `monitoring-service.ts` — recalculation run, snapshot capture and alert
  generation.
- `history-store.ts` — persistence adapter behind an interface.

All server modules call `assertServerOnly()` so they cannot be imported into a
client bundle.

### API routes (`app/api/ai`)

See `API_DOCUMENTATION.md`.

### Components

- `ValidatorIntelligencePanel` — user-facing recommendation card on `/staking`.
- `IntelligenceAdminSection` — admin dashboard section on `/admin`.

## Data flow: a user delegation

1. User connects a wallet and opens `/staking`.
2. The panel requests a recommendation for the selected profile.
3. The server reads live validators, attaches stored history, scores and ranks
   them, and returns a primary plus two alternatives.
4. User presses **USE THIS VALIDATOR**. The panel immediately POSTs to
   `/api/ai/eligibility`, which re-reads the vote account from mainnet.
5. On success the validator is merged into the staking console and selected.
6. Pressing **Delegate** triggers a second eligibility POST before the
   transaction is built. A failure aborts the stake; there is no fallback
   substitution.
7. The existing client builds the stake-account creation and delegation
   instructions; the user's wallet signs and submits them.

The AI never signs, never holds keys, and never moves an existing stake.

## Scoring pipeline

```
ValidatorRawData
  ├─ reliability       (uptime / delinquency)
  ├─ voting            (skip rate, vote success)
  ├─ rewards           (gross APY → net after commission)
  ├─ commission        (rate + recorded changes)
  ├─ consistency       (stored snapshot variance)
  ├─ decentralisation  (relative activated stake)
  └─ operational       (Jito/MEV, identity, source diversity)
        ↓ weighted, rounded
ScoreBreakdown + total + confidence + risk + reasons/warnings
        ↓ profile re-weighting
Profile score → ranked recommendation
```

## Persistence

`history-store.ts` exposes an interface with:

- `appendSnapshots`, `getHistory`, `getAllHistory`, `getLatestByValidator`
- `appendAlerts`, `getAlerts`
- `appendRecommendation`, `getRecommendations`
- `getStatus`, `reset`

Adapters (`src/services/validator-intelligence/history-persistence.ts`):

- **Default (development):** JSON file at `/tmp/solminer-intelligence.json`
  (overridable with `SOLMINER_INTELLIGENCE_STORE`), plus an in-memory cache and
  a serialised write queue. Explicitly **not** durable on serverless hosting.
- **Production:** Upstash Redis REST (same `UPSTASH_REDIS_REST_URL` /
  `UPSTASH_REDIS_REST_TOKEN` credentials as the rewards ledger). The document
  carries a `casVersion` and writes use a Lua compare-and-set with retry, so
  concurrent serverless instances cannot silently overwrite each other. Redis
  provides token authentication, replication and backups. The optional
  `SOLMINER_INTELLIGENCE_REDIS_KEY` overrides the default key.

`history-store.ts` holds all store logic and calls `persistence.read()` /
`persistence.mutate()`. No caller changes are needed to switch backends, and
the admin status card reports the active backend via `storePath`.

## Scheduling

`vercel.json` registers one daily cron (`0 0 * * *`) against
`/api/ai/cron`. The route requires `Authorization: Bearer $CRON_SECRET`, which
Vercel sends automatically when the variable is configured. Without the secret
the route refuses to run.

Administrators can also trigger a run manually from `/admin`, which requires a
wallet signature.

## Alerting

Alerts describe a **change since the previous stored snapshot**:

| Type | Level | Trigger |
|---|---|---|
| `DELINQUENT` | CRITICAL | Validator becomes delinquent |
| `RECOVERED` | INFORMATION | A previously delinquent validator returns |
| `ELIGIBILITY_FAILED` | CRITICAL | A previously eligible validator stops satisfying the policy |
| `COMMISSION_INCREASE` / `COMMISSION_IMPROVEMENT` | WARNING / INFORMATION | Commission moves ≥ 0.5 points |
| `SKIP_RATE_INCREASE` | WARNING | Skip rate rises ≥ 5 points |
| `SCORE_DROP` / `SCORE_IMPROVEMENT` | WARNING / INFORMATION | Score moves ≥ 5 points |
| `STAKE_CHANGE` | INFORMATION | Delegated stake moves ≥ 10% |
| `DATA_STALE` | WARNING | Evidence older than 24 hours |

A first observation for a validator records a snapshot but raises no alert, so a
fresh store cannot flood the feed with one critical alert per delinquent
validator. The absolute counts remain visible in the admin summary.

## Failure behaviour

| Failure | Behaviour |
|---|---|
| RPC unavailable | Recommendation returns 503. Staking eligibility check fails and the stake is aborted. |
| Stakewiz unavailable | Scoring proceeds RPC-only; confidence drops; a warning is surfaced. |
| Missing uptime/APY | Neutral category values with explicit warnings; confidence lowered. |
| Stale evidence | Confidence capped at MEDIUM; eligibility rejects evidence older than 5 minutes. |
| Store write failure | Logged; the request still succeeds. History is lost for that run only. |
| External AI model unavailable | No impact: explanations are deterministic templates. |
