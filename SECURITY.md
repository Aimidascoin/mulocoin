# SOLMINER AI — Security

## Non-negotiable guarantees

1. The AI **never** signs a transaction.
2. The AI **never** moves, undelegates or redelegates an existing stake.
3. The AI **never** stores or requests private keys or seed phrases.
4. The user's wallet remains the only authority that can sign and submit.
5. Validator eligibility is re-verified against mainnet immediately before a
   staking transaction is built.
6. A failed or incomplete verification stops the staking flow. Another
   validator is **never** silently substituted.

## Eligibility verification

`ValidatorEligibilityService` (`src/services/validator-intelligence` +
`src/lib/intelligence/eligibility.ts`) checks, in order:

1. vote public key is a syntactically valid Solana address,
2. the verified key matches the user's selected key,
3. the RPC cluster is `mainnet-beta`,
4. the vote account exists,
5. the account is owned by `Vote111111111111111111111111111111111111111`,
6. a valid validator identity is present,
7. the account is an active epoch vote account,
8. the validator is not delinquent,
9. commission is a finite number in 0–100,
10. evidence is no older than 5 minutes.

Any missing fact ⇒ `verified: false`. Failure responses carry a reason and are
shown to the user.

Where this is enforced:

- `USE THIS VALIDATOR` performs a verification before selecting the validator.
- The **Delegate** button performs a second verification immediately before
  transaction construction and aborts on failure.

### Known limitation

The existing staking flow builds the transaction in the browser. The backend
verification is an enforced API gate used by the UI, but a caller who bypasses
the UI could construct a delegation directly. Closing that gap requires a
server-side transaction-building endpoint; that is documented as remaining
work rather than claimed as done.

## Administrator authentication

`/api/ai/admin` and manual monitoring runs require a wallet signature:

1. client requests a nonce from `/api/admin/nonce`,
2. the creator wallet signs the challenge message,
3. the server verifies the Ed25519 signature with Node crypto, checks the
   challenge expiry, marks it spent, and compares the address with
   `CREATOR_WALLET`.

Read access to the intelligence admin feed is not open: `GET /api/ai/admin`
returns 405.

## Scheduled monitoring authentication

`/api/ai/cron` refuses to run unless the request carries
`Authorization: Bearer $CRON_SECRET`. Vercel Cron supplies this automatically
when the variable is configured. Anonymous `?run=1` monitoring triggers are
rejected.

## Secret handling

- RPC credentials and API keys stay in server environment variables.
- Client components only call `/api/ai/*` or the existing app APIs.
- Server-only modules call `assertServerOnly()` so accidental client imports
  fail loudly.
- No keys are written to the history store or returned in API responses.

## Score integrity

- All numbers are computed deterministically from evidence.
- Third-party scores cannot override SOLMINER scores: they are never read.
- High APY or 0% commission cannot override eligibility guards.
- Every score is stamped with `SOLMINER-SCORE-1.0`.
- Historical snapshots are immutable; a methodology change requires a new
  version.

## Data exposure

| Endpoint | Exposure |
|---|---|
| `/api/ai/recommendation` | Public. Returns public-chain validator data and computed scores. |
| `/api/ai/validators` | Public. Public-chain data. |
| `/api/ai/eligibility` | Public. Public-chain verification result. |
| `/api/ai/rewards` | Public. Pure calculation. |
| `/api/ai/history` | Public. Stored validator snapshots (no user data). |
| `/api/ai/admin` | Creator wallet signature required. |
| `/api/ai/monitor` (run) | Creator wallet signature or cron secret. |
| `/api/ai/cron` | `CRON_SECRET` required. |

No endpoint returns private keys, user identity, or wallet balances.

## Abuse resistance

- In-process 45-second cache on live validator reads.
- Enrichment limited to the top 250 validators by stake.
- 8-second enrichment timeout.
- JSON store trims to bounded sizes (snapshots, alerts, recommendations,
  source health).
- Monitoring cannot be triggered anonymously.

## Remaining hardening work

- Rate-limit public `/api/ai/*` reads at the edge.
- Move the store to a durable database with access controls and backups.
- Add audit logging for administrator actions beyond signature verification.
- Add a server-side transaction builder if strict backend enforcement is
  required.
