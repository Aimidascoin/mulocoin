# Testing

Four layers, all runnable locally and in CI. No secrets are needed for any
automated layer.

| Layer | Command | What it covers |
|---|---|---|
| Types | `npx tsc --noEmit` | Whole repo, strict mode |
| Lint | `npm run lint` | ESLint (0 errors / 0 warnings target) |
| Unit | `npm test` | Pure logic: scoring, fees, eligibility, auth, rate limits, persistence, delegation |
| Coverage | `npm run test:coverage` | V8 coverage for `src/lib/**` and `src/services/**` |
| E2E smoke | `npm run build && npm run e2e` | Public pages, health JSON, API validation, rate-limit headers |
| Manual wallet | runbook below | Real mainnet signing flows |

Coverage reports go to `coverage/` (git-ignored). Playwright writes
`playwright-report/` and `test-results/` (also ignored).

## E2E setup

```bash
npm install
npx playwright install chromium
npm run build
npm run e2e
```

The Playwright config starts `next start` automatically on port 3000. To test
an existing deployment instead:

```bash
E2E_BASE_URL=https://www.mulocoin.online npm run e2e
```

CI runs E2E as its own job (`.github/workflows/ci.yml`), installing Chromium
with `--with-deps` and building the app first.

## Manual wallet runbook

Automated E2E deliberately does not sign transactions: that needs a funded
mainnet wallet and a browser extension. Run these on a real wallet with only
funds you are willing to risk:

1. **Validator eligibility gate.** Open `/staking`, select a validator, press
   **USE THIS VALIDATOR**, then **Delegate**. Confirm the server prepares the
   transaction (check the Network tab for `POST /api/staking/delegate/prepare`).
   Direct-call that endpoint with a delinquent vote account — expect HTTP 403.
2. **Stake account key stays local.** Confirm the request body contains only
   `stakeAccountPubkey` (a public key), never a secret key.
3. **Fee disclosure.** Open `/staking` Liquid tab, enter an amount and confirm
   the displayed fee equals the configured basis points before signing.
   Check `?ref=<wallet>` shows the referrer address and its share.
4. **Reward claim.** Open `/rewards`, sign a quest claim. Confirm only a message
   signature is requested — never a transaction or token approval.
5. **Admin.** Visit `/admin`, sign the challenge with the creator wallet, then
   call `POST /api/admin/audit` with the same credentials and verify the new
   entries appear with actor, IP and outcome.
6. **Rate limits.** Fire 130 rapid GETs at `/api/market`; around request 121
   expect HTTP 429 with `Retry-After` and `X-RateLimit-Remaining: 0`.

Record results and any screenshots in the deployment notes, as previous stages
did in `BUILD_STATUS.md`.

## What is intentionally not automated

- Browser-extension wallet approval dialogs (not deterministic in headless CI).
- RPC-dependent assertions that would fail when an upstream provider is down;
  the app is designed to show "Data unavailable", so smoke tests assert only
  page load and absence of uncaught exceptions.
- Visual snapshot diffs (no design-token baseline yet).
