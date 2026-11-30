# Google Readiness Report

Checked live on **2026-11-30** against `https://www.mulocoin.online`.
This is a factual technical audit, not a ranking promise.

## 1. What was already correct

| Check | Live result |
|---|---|
| Page titles | Present on every checked page (18–61 characters) |
| Meta descriptions | Present on every checked page (132–204 characters) |
| Canonical URLs | Present and self-referencing on all checked pages |
| `robots.txt` | `Allow: /`, blocks `/admin`, `/creator`, `/settings`, `/portfolio`, `/api/`, points to the sitemap |
| `sitemap.xml` | 35 URLs before this change, now 40 with the five new guides |
| Structured data | Organization + WebSite in the root layout; Article + FAQPage + BreadcrumbList on every learning guide; FAQPage on `/faq`; CollectionPage on `/learn` |
| Open Graph / Twitter cards | `og-image.png` exists and is referenced with 1200×630 dimensions |
| Domain verification file | `public/google9e4624453bf44d3f.html` is deployed |
| `metadataBase` | Set to `https://www.mulocoin.online` |
| `GOOGLE_SITE_VERIFICATION` | Supported by the env config with a fallback token |
| Private pages noindexed | `/admin`, `/creator`, `/settings`, `/portfolio` |

**Conclusion:** the technical foundation was already solid. No emergency fixes were needed.

## 2. What I changed in this pass

1. Added five new indexable guides to the single source of truth
   (`src/lib/learning-guides.ts`) and created their pages:
   - `/learn/what-is-mulocoin`
   - `/learn/how-to-buy-mulo`
   - `/learn/solana-bonding-curve-explained`
   - `/learn/pumpfun-graduation-pumpswap`
   - `/learn/how-to-check-token-safety`
2. Added the **Tokens & trading** category to the learning hub and refreshed the
   shared guide `dateModified` to 2026-11-30. The sitemap picks up new guides
   automatically because it reads the same registry.
3. Expanded the hub description to cover the new topics.

These target questions people actually search, and they double as honest
landing pages for the ad campaign (`docs/GOOGLE_ADS_PACK.md`).

## 3. What only you can do in Google

1. **Search Console:** verify ownership of `www.mulocoin.online` (the HTML file is
   already deployed, so "HTML tag / file" verification should work).
2. Submit `https://www.mulocoin.online/sitemap.xml` and use **URL Inspection →
   Request Indexing** for the five new guides.
3. Check **Pages → Indexing** after a few days for "Discovered – currently not
   indexed" and fix any real errors reported there.
4. If you want ads: create the Google Ads account, complete financial-services
   verification, set the budget, and publish the prepared campaign.

## 4. Honest limitations

- No one can guarantee a ranking or a traffic number.
- New pages typically take days to weeks to appear, longer to rank.
- Crypto/finance keywords are competitive and Google applies extra policy checks.
- Structured data does not create rich results automatically; Google chooses.
- Scores and "verified" badges from chart sites are not Google endorsements.

## 5. How to measure success

| Signal | Where | What it means |
|---|---|---|
| Impressions / clicks | Search Console → Performance | Google is showing the pages |
| Indexed pages | Search Console → Pages | New guides are discoverable |
| Queries | Search Console → Performance | Which questions bring people in |
| Conversions into `/trade` or `/staking` | Your own analytics / server logs | Visitors took a real action |

Do not buy backlinks or fake traffic. That can get the domain penalised and
cannot be undone quickly.
