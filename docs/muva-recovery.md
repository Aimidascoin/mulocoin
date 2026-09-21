# MUVA recovery runbook

Verified on-chain state (readable today, no keys needed):

| Check | Value |
|---|---|
| DBC pool (`8SWjBS3k…CBcQ`) `isMigrated` | `1` |
| `migrationProgress` | `3` |
| Quote vault `Arxw8zg…Dvh` | `0.489453938 SOL` |
| Base vault `DPokaoH…y2ya` | `200,021.063327 MUVA` |
| Other MUVA token accounts / pool vaults | none with balance |
| Last vault activity | launch day, one successful migration tx + 4 failed instructions |

Conclusion: the bonding curve filled, migrated to Meteora DAMM, and no live
market backs MUVA today. Curve swaps on the DBC contract are permanently
closed by the program. **The frontend is not the blocker — no liquidity exists
to trade against.**

## Re-check state (anytime)

```bash
node scripts/dump-muva-pool.mjs
```

Expect `isMigrated = 1`, `migrationProgress = 3`.

## Recovery options

Both require the operator wallet (the account that holds the mint/pool
authority. MUVA.creator is `7GtSarEH…apEPG`). The site never holds keys, so
these are executed from a signed client, not from the server.

### Option A — Re-list MUVA on a fresh pool

1. Withdraw the migration leftovers from the DBC vaults (MUVA `DPokaoH…y2ya`,
   SOL `Arxw8zg…VDvh`) using the DBC SDK's leftover-withdrawal flow (the pool
   flags `isWithdrawLeftover` / `isCreatorWithdrawSurplus`). Verify the exact
   SDK method against `@meteora-ag/dynamic-bonding-curve-sdk` before signing.
2. Re-launch MUVA with the existing order-preparation plumbing:
   `/api/dbc/config/prepare` -> `/api/dbc/config/submit`,
   then `/api/dbc/pool/prepare` -> `/api/dbc/pool/submit`
   (these build the correct DBC instructions; the wallet + mint keypair sign).
3. Update `src/lib/muva.ts` with the new pool/vault/config addresses.
4. Deploy. The `/muva` page and swap terminal light up automatically once the
   new pool is live and `curveComplete` is false.

### Option B — Re-fund the migrated DAMM pool

If the DAMM pool address is known to the operator, add liquidity to it. The
swap terminal would then need a DAMM/Jupiter route for MUVA instead of the DBC
`/api/muva/swap/*` backend — substantial new integration work, only worth it
if the DAMM pool is considered the permanent listing.

## Not worth doing

- Calling `/api/muva/swap/prepare` against the old DBC pool: the program will
  reject curve swaps (pool is migrated).
- A frontend-only "unlock trading" toggle: there is no on-chain liquidity to
  accept the swap.