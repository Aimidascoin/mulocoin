# Third-Party Token Profiles — Status & Claim Runbook

Why this exists: AI search answers (Google AI Overviews etc.) weigh
independent third-party profiles more than a project's own site. Completing
canonical profiles on the platforms below is the main lever — besides
server-rendered trust facts on mulocoin.online itself — for making those
answers factual. Audited live on 2026-12-15.

Official mint (use this exact address everywhere):
`CrW8SUAiL7hvCTkKL4esWyTE5XiqANZZo5sW3GXQpump`

## Verified state (2026-12-15)

| Platform | State | Evidence |
|---|---|---|
| RugCheck | ✅ Complete, clean | API summary: score 1.0 (100/100), `risks: []` — https://rugcheck.xyz/tokens/CrW8SUAiL7hvCTkKL4esWyTE5XiqANZZo5sW3GXQpump |
| GeckoTerminal | ✅ Indexed | Token record (name/symbol/image, supply) + MULO/SOL pool `BPbS4oFJEBP4kT3JrZWbQyJu3EgfQ7TpcRFsm4PsruuW`; `coingecko_coin_id: null` until a CoinGecko listing exists — https://www.geckoterminal.com/solana/tokens/CrW8SUAiL7hvCTkKL4esWyTE5XiqANZZo5sW3GXQpump |
| DexScreener | ❌ Not indexed yet | Token search API returns **0 pairs** for the mint. A token profile can only be claimed once a pair is indexed; indexing follows real liquidity/volume. Re-check after volume grows, then claim (below) |
| pump.fun | ✅ Coin page exists | https://pump.fun/coin/CrW8SUAiL7hvCTkKL4esWyTE5XiqANZZo5sW3GXQpump (frontend API returns 530 to bots; page itself is live) |
| Solscan | ⚠️ Metadata audited 2026-12-15 (see below) | Token-2022 metadata extension is present (name/symbol/uri) but `updateAuthority` is **null — metadata is immutable**, and the IPFS JSON has no social/website links. Socials can only be added via DexScreener profile (when indexed) / pump.fun creator settings, not on-chain |
| CoinGecko / CMC | ❌ Not listed | A previous CoinGecko application was declined pre-graduation (see `docs/mulo-coin-listing-application.md`). Re-apply after graduation/volume criteria are met; do not pay third-party "listing agents" |
| Jupiter token list | ❌ Not listed | Strict verification requires volume/liquidity track record; revisit post-graduation |

## Metadata audit (2026-12-15, on-chain verified)

- No Metaplex metadata PDA exists for this mint (checked via RPC):
  display metadata lives in the **Token-2022 metadata extension** on the
  mint account itself — `name: MuloCoin`, `symbol: MULO`,
  `uri: https://ipfs.io/ipfs/bafkreifimsztfbm33h5x3kczmeddcgtuig53wlvrduxkzyg36so6haygri`,
  `updateAuthority: null` (immutable), `additionalMetadata: []`.
- The IPFS JSON (fetched via Pinata gateway) contains name, symbol,
  description, image, `showName`, `createdOn: https://pump.fun` and a
  coin_community link — but **no website/Twitter/Telegram/Discord fields**,
  and the pump.fun coin page About section likewise shows no social links.
  Because update authority is null, these can never be added on-chain;
  use the DexScreener profile claim (when indexed) instead.
- The image asset itself is healthy (206 KB JPEG via Pinata gateway);
  the `ipfs.io` gateway intermittently returns HTTP 429, so some wallets
  may occasionally show a broken image — out of our control (immutable URI).

## Copy-paste profile text

Short description (under most platforms' limits):

> MuloCoin ($MULO) is a fair-launch community token on Solana (Token-2022),
> launched via the pump.fun bonding curve. Fixed supply of 1,000,000,000
> MULO. Mint authority renounced and freeze authority unset on-chain — no
> new tokens can be minted and no wallet can be frozen. No presale and no
> team allocation; everyone buys through the public curve. Non-custodial
> dashboard with live on-chain treasury, trust receipt and verification
> links. Memecoin — price is volatile and can fall to zero; not financial
> advice.

Links to use: website https://www.mulocoin.online · trade
https://www.mulocoin.online/trade · verify https://www.mulocoin.online/verify ·
X https://x.com/MuloCoin · Telegram https://t.me/MuloCoin · Discord
https://discord.gg/gcMQwPkwR==

## Claim runbook (when each becomes available)

1. **DexScreener** (after the pair is indexed): open the token/pair page,
   use "Update Token Info", connect the **creator wallet** and sign the
   verification message, submit description + links above. Never enter a
   seed phrase anywhere — signing a message is enough.
2. **Solscan**: use the token page's info/update flow with the creator
   wallet signature; confirm logo, name, symbol and socials match the
   official channels on /verify.
3. **CoinGecko/CMC**: submit via their official listing forms only, using
   the existing draft in `docs/mulo-coin-listing-application.md` (numbers
   must be refreshed from the live snapshot API at submission time).
4. **After any change**: re-check Google AI answers weekly ("MuloCoin
   scam", "is MuloCoin legit") and use Google's incorrect-answer feedback
   with Solscan/RugCheck links. Expect weeks–months, not days.

Security rules: only ever sign with the creator wallet on the official
platform domains; MuloCoin team will never ask for a seed phrase.
