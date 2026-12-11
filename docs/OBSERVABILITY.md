# Observability

The app emits structured JSON logs and (optionally) webhook alerts. No paid
observability account is required; the same primitives work locally and on
Vercel.

## Structured logs

`src/lib/ops/logger.ts` writes one JSON object per line:

```json
{"ts":"2026-11-29T12:00:00.000Z","level":"warn","scope":"health","message":"Service degraded","reason":"..."}
```

Field names matching `apiKey|token|secret|authorization|password|mnemonic|privateKey|seed`
are recursively replaced with `[REDACTED]` before serialisation. Warnings and
errors go to stderr; info/debug go to stdout.

Currently instrumented:

| Scope | Events |
|---|---|
| `health` | Healthy ↔ degraded transitions (not every probe) |
| `ai/cron` | Monitoring run completed / failed |
| `staking/delegate/prepare` | Refusals and unexpected failures |

Add `log(level, scope, message, fields)` to any server route; it is a no-op-free
single line, so log drains can filter by `scope` and `level`.

## Webhook alerts

Set a server-only `OPS_ALERT_WEBHOOK_URL` (Slack or Discord incoming webhook).
`src/lib/ops/alerts.ts` posts a short text message. Without the variable nothing
is sent and no network call is made.

| Alert | Severity | Dedupe key |
|---|---|---|
| Health check degraded | warning | `health:degraded` |
| Validator monitoring run failed | critical | `cron:monitoring-failed` |
| Delegation prepare failed unexpectedly | critical | `staking:prepare-failed` |

Alerts are deduplicated for 15 minutes per key (`createAlertDeduplicator`) so a
repeating outage cannot flood the channel. Delivery failures are swallowed:
alerting never breaks the request path.

## Health endpoint

`GET /api/health` returns:

- `status`: `ok` or `degraded`
- `tradingEnabled` plus the seven mainnet verification checks and the
  intelligence-store check
- `observability.checkedAt`, `uptimeSeconds`, `logFormat`, `alertsConfigured`,
  `durableStore`, `intelligenceBackend`

The endpoint is `force-dynamic`; it always performs fresh checks. Point an
external uptime monitor (UptimeRobot, Better Stack, Vercel Monitoring) at it
and alert on any non-200 or `status !== "ok"`.

## Recommended wiring

1. Create a Slack/Discord incoming webhook and set `OPS_ALERT_WEBHOOK_URL` in
   Vercel (server-only, never `NEXT_PUBLIC_`).
2. Set `CRON_SECRET` so the daily Vercel cron can run (already required).
3. Set `UPSTASH_REDIS_REST_URL` / `UPSTASH_REDIS_REST_TOKEN` to make the
   intelligence history store durable; `/api/health` then reports
   `durableStore: true`.
4. Add an external uptime check on `/api/health` with a 60-second interval.

## What is deliberately not included

No APM tracing, no browser session replay, no third-party analytics script.
Those would add client-side weight and privacy surface. The app's "real data
only" rule applies to observability too: missing configuration reports
`alertsConfigured: false` rather than pretending alerts are active.

First-party funnel aggregates (daily event/page counters only — no wallets,
IPs, or query strings) feed the owner-only Owner Daily Brief; see
`docs/BACKEND_INTELLIGENCE.md`. That is server-side aggregation of
allowlisted events, not a third-party analytics script.
