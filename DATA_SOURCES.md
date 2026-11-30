# MuloCoin — SOLMINER Data Sources

> Data policy for the validator-intelligence engine embedded in the MuloCoin
> Dashboard.

## Principle

Third-party services provide **raw data**, never decisions. SOLMINER computes
its own scores, rankings and eligibility outcomes from evidence.

## Authoritative source: Solana mainnet RPC

Used for:

- validator list (`getVoteAccounts`)
- vote public key, identity public key
- commission
- activated stake
- epoch credits, last vote
- delinquent set
- epoch vote-account flag
- account existence and owner program (`getAccountInfo`)
- genesis hash for cluster detection

Connection selection is handled by the existing
`src/services/solana/server.ts` helper, which rotates across the configured
`NEXT_PUBLIC_SOLANA_RPC_URL`, Helius, the public mainnet endpoint and
PublicNode. Credentials remain server-side.

### Cluster detection

The genesis hash is compared with known values:

| Genesis hash | Cluster |
|---|---|
| `5eykt4UsFv8P8NJdTREpY1vzqKqZKvdpKuc147dw2N9d` | mainnet-beta |
| `EtWTRABZaYq6iMfeYKouRu166VU2xqa1wcaWoxPkrZBG` | devnet |
| `4uhcVJyU9pJkvQyS88uRDiswHXSCkY3zQawwpjk2NsNY` | testnet |

Unknown or unreachable ⇒ eligibility fails safely.

## Optional enrichment: Stakewiz

`https://api.stakewiz.com/validators`

Fields consumed (when present):

- `name`
- `uptime`
- `skip_rate`
- `apy_estimate`
- `jito`
- `mev_commission`

Constraints:

- 8-second timeout, `no-store`.
- At most 250 highest-stake validators are enriched to bound payload size.
- Failure is non-fatal: scoring proceeds RPC-only, confidence drops and a
  warning is returned to the caller.
- Stakewiz **scores** are never read. Only raw evidence fields are used.

## Data quality handling

| Concern | Handling |
|---|---|
| Duplicate vote accounts | De-duplicated by vote public key. |
| Conflicting counts | A validator present in the delinquent set is marked delinquent even if also returned as current. |
| Freshness | Every fetch is timestamped. Evidence older than 24h caps confidence at MEDIUM; eligibility rejects evidence older than 5 minutes. |
| Source attribution | Each validator records `source` and `sources`; operational scoring credits source diversity. |
| Source failure | Recorded in the store's `sourceHealth` and surfaced in admin. |
| Rate limits | Live validator data is cached in-process for 45 seconds; eligibility always re-reads. |
| Stale display | The UI shows last-updated time and a stale warning when applicable. |

## What is **not** used

- Stakewiz or Validators.app **scores/rankings**.
- Popularity or social metrics as scoring inputs.
- Any hardcoded validator recommendation.
- Simulated or seeded validator data in the production path.

Unit tests use synthetic fixtures, which never reach the live API responses.

## Environment variables

| Variable | Purpose |
|---|---|
| `NEXT_PUBLIC_SOLANA_RPC_URL` | Optional preferred RPC endpoint. |
| `HELIUS_API_KEY` | Helius RPC key (server-side). |
| `SOLMINER_INTELLIGENCE_STORE` | Optional path for the JSON history store. |
| `CRON_SECRET` | Authenticates the scheduled monitoring run. |

Never expose server-only keys to the browser. The client only calls the
`/api/ai/*` routes.

## Provenance in stored records

Each snapshot stores:

- timestamp
- methodology version
- vote and node public keys
- commission, activated stake
- delinquency and epoch-vote flags
- uptime, skip rate, net APY
- score and confidence
- source label

This allows any historical score to be traced back to its evidence.
