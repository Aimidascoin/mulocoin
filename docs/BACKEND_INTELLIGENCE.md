# Backend Intelligence — Owner Daily Brief (OWNER-BRIEF-1.0)

Invisible backend intelligence for the operator. Visitors never see it; the
creator wallet sees one daily brief in `/admin` (and critical anomalies as an
ops webhook). Deterministic rules over live evidence — same input ⇒ same
output, versioned like SOLMINER. No LLM invents numbers.

## Phases

| Phase | What | Where |
|---|---|---|
| 1 | Privacy-light funnel aggregates + Owner Daily Brief + daily cron digest | `src/lib/ops/funnel.ts`, `src/services/ops/*`, `app/api/telemetry/funnel`, `app/api/admin/brief`, `/api/ai/cron` |
| 2 | Data-quality, rewards-liability and setup guards inside the brief | `src/lib/ops/owner-brief.ts` (`detectAnomalies`) |
| 3 | Owner-only admin surface (invisible to visitors) | `src/components/admin/OwnerBriefSection.tsx` on `/admin` |

## Funnel privacy contract

Only daily aggregate counters are stored (90-day retention):

- event counts from a fixed allowlist (`page_view`, `wallet_connect`,
  `wallet_connect_failed`, `trade_prepare`, `trade_confirmed`,
  `stake_prepare`, `stake_confirmed`, `alert_created`, `reward_claimed`,
  `referral_landing`),
- page-path counts (pathname only — query strings stripped server-side),
- a `hasReferral` boolean count. The referral wallet/code is never sent.

No wallet addresses, IPs, user agents, or raw referrers are accepted or
stored; unknown input fields are dropped by validation
(`validateFunnelEvent`). `/admin` page views are not recorded. No third-party
analytics script is loaded.

## Storage

Durable (Upstash Redis key `mulo:ops:funnel:v1`) when
`UPSTASH_REDIS_REST_URL`/`UPSTASH_REDIS_REST_TOKEN` are configured — or the
equivalent `KV_REST_API_URL`/`KV_REST_API_TOKEN` pair from a Vercel
Marketplace install (matched-pair resolution in `src/lib/redis-rest.ts`;
the read-only KV token is never used). Without Redis, aggregates live in instance
memory and are lost on cold start; the brief reports
`STORE_NOT_DURABLE` until Redis is provisioned.

## What the brief checks

- Trading verification passing (`TRADING_DISABLED`, critical).
- Monitoring freshness (never run / stale > 36h against the daily cron).
- Latest per-source health from the intelligence store.
- Source divergence (data-quality guard): each monitoring run measures
  RPC-vs-StakeWiz commission disagreement over the enriched top set (RPC
  stays authoritative for scoring; StakeWiz reports bps, converted to
  percent at ingestion). >5% of compared validators differing by
  >=1pt warns, >20% is critical (`SOURCE_DIVERGENCE`). Stats ride on the
  run's source-health entry; aggregate counts are also exposed in the
  public recommendation payload. Small samples (<50 compared) are ignored.
- Cost trend (cost optimizer v1): each run stamps duration, RPC calls and
  enrichment payload bytes on its source-health entry. The brief warns
  (`COST_SPIKE`) when the latest run exceeds twice the trailing median
  duration. Recommendation appends are deduped (same primary+commission
  within 1h skipped — each append rewrites the whole store document), and
  last read/write document bytes are exposed in the brief status. Runs also
  stamp store document bytes measured pre-append; optional absolute caps
  (`COST_BUDGET_MAX_DURATION_MS`, `COST_BUDGET_MAX_STORE_BYTES` env, unset =
  unbounded) warn as `COST_BUDGET_EXCEEDED`.
- Setup checklist: durable Redis, `OPS_ALERT_WEBHOOK_URL`, `CRON_SECRET`,
  rewards ledger configured.
- Funnel conversions (7d vs previous 7d): page views, wallet-connect rate,
  trade/stake intent, stake confirmations, referral landings, top pages.
- Rewards guards: outstanding points (≈ issued × live rate − redeemed)
  vs treasury MULO (>80% = critical), daily pool ≥80% used, pending
  redemptions awaiting the operator signature.
- Rewards reconciler: every brief generation also re-checks ledger
  invariants in base units — paid records vs the redeemed-total counter
  (exact while the 100-window redeem list is complete, one-sided after),
  pending liability within unclamped outstanding, and treasury coverage.
  Any failure is `REWARDS_DRIFT` (critical) naming the broken invariant.
- Bonding-curve progress (unavailable ≠ 0; ≥90% flags graduation prep).

Every anomaly carries a concrete next action. The brief is read-only: it
recommends, the operator approves and executes in `/admin`. It never holds
keys and never trades.

## Daily digest

The existing daily Vercel cron (`/api/ai/cron`, `CRON_SECRET`-gated) runs
validator monitoring, then best-effort generates the brief, logs its counts,
and webhooks only when a critical anomaly exists. A brief failure never
fails the monitoring run.

## Future (not built)

- Search Console query mining → next learn-guide topics (needs a
  Search Console API token; drafts stay human-approved).
- User-visible premium alerts/insight tiers tied to $MULO holdings/fees.
  (v1 shipped — stake-or-hold SOLMINER Pro gating rankings/history; see
  `docs/premium.md`. Watchlist alerts remain future work.)
- A true LLM narrator, constrained to the brief's structured fields only.
  (v1 shipped, env-gated: `LLM_API_KEY` + `LLM_MODEL` required,
  OpenAI-compatible endpoint. Numbers-locked validation — any number not
  in the report discards the narration; Redis-cached 1h per report hash;
  absent env leaves the deterministic brief unchanged.)
