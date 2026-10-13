# Rewards operator runbook

The points program is fully deployed and dormant. Two on-chain/off-chain
conditions light it up with zero code changes: the ledger below, and (for
redemption, not claiming) graduation.

## 1. Provision the ledger (one time, ~2 minutes)

1. Vercel dashboard → the `mulocoin-dashboard` project → **Storage** →
   **Create** → **Upstash Redis**.
2. Accept the defaults. Vercel adds `UPSTASH_REDIS_REST_URL` and
   `UPSTASH_REDIS_REST_TOKEN` to the project env automatically.
3. **Redeploy** (or push any commit) so serverless functions pick up the env.
4. Verify: `GET /api/rewards/balance?address=<any-wallet>` flips from
   `{ configured: false }` to balances + quest states. `/rewards` stops
   showing "Opening soon".

No keys, no secrets beyond what Vercel manages. The site never holds
treasury keys — payouts are signed by the operator wallet in `/admin`.

## 2. Economics (all live, all changeable without code)

| Knob | Value | Where |
|---|---|---|
| Quests | check-in 100/d · hold-100k 150/d · first-buy 300 once · referral 200 | `src/lib/rewards/quests.ts` |
| Wallet daily cap | 500 pts | `WALLET_DAILY_CAP` |
| Global daily pool | 10,000 pts | `DAILY_POOL_CAP` |
| Redemption rate | **1 point = 1 MULO** | `REWARDS_MULO_PER_POINT` env (default 1) |
| Redemption gate | bonding-curve graduation | on-chain `complete` flag |

At max emission the treasury outflow is 10k MULO/day against today's
~4.59M treasury (~460 days of runway). Change the env rate + redeploy to
adjust; `/api/rewards/redemption` always reports the live rate so the UI
can never state a stale one.

## 3. Operating redemptions

`/admin` → verify → **Rewards Redemptions**:

- **Pay**: builds the unsigned Token-2022 transfer (treasury → user ATA,
  creating the ATA if needed), you sign, server broadcasts. The submit
  endpoint re-verifies the signed tx byte-for-byte against the prepared
  payout — amount, source, destination, authority — so a substituted tx
  cannot slip through. Success links the Solscan signature on the row.
- **Refund**: cancels a pending redemption and returns the points. Use it
  for mistaken/duplicate requests. Nothing ever vanishes: points are either
  in the wallet, pending, or paid on-chain.

`/verify` tracks pending liability + lifetime redeemed MULO publicly.

## 4. Debugging

- Redis keys all live under `mulo:rewards:` (`bal:`, `earned:`, `claim:`,
  `pool:`, `redeem:`, `redeem-list`, `redeem-open:`, `issued-total`,
  `redeemed-total`, `feed`, `nonce:`, `proof:`, `ref:`, `ever:`).
- Claim rejected as `locked` → curve hasn't graduated; expected.
- Claim rejected as `treasury-short` → points stay put; top up the
  treasury wallet or lower the rate.
- Nonce/signature errors → wallet didn't sign the exact challenge message;
  request a fresh nonce (10 min TTL, single-use globally).
