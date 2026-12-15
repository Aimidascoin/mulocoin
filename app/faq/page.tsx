import type { Metadata } from "next";
import Link from "next/link";
import { buildPageMetadata } from "@/lib/seo";
import { MULOCOIN } from "@/lib/mulocoin";

export const metadata: Metadata = buildPageMetadata({
  title: "MuloCoin FAQ | Frequently Asked Questions",
  description:
    "Frequently asked questions about MuloCoin ($MULO): buying, trading, tokenomics, verification, wallet safety and on-chain data on Solana.",
  path: "/faq",
  keywords: [
    "MuloCoin FAQ",
    "MULO frequently asked questions",
    "MuloCoin Solana",
  ],
});

const FAQ_GROUPS: {
  title: string;
  items: { q: string; a: string; href?: string; hrefLabel?: string }[];
}[] = [
  {
    title: "Buying & trading",
    items: [
      {
        q: "How do I buy $MULO?",
        a: `Connect a Solana wallet on the Trade page and swap SOL for MULO. There is no presale and no team allocation — everyone, including us, buys the same way through the open bonding curve.`,
        href: "/trade",
        hrefLabel: "Go to Trade →",
      },
      {
        q: "What price does the site show, and where does it come from?",
        a: "The price is pulled live from the pump.fun bonding curve (or Jupiter once graduated). You can watch the exact source and latency of every number on the Data Status page.",
        href: "/status",
        hrefLabel: "View Data Status →",
      },
      {
        q: "Is there a trading fee?",
        a: `Two fees apply to a swap placed through this site. The pump.fun bonding curve charges its protocol fee of 1.25% — 0.30% to the coin's creator and 0.95% to the pump.fun protocol (per pump.fun/docs/fees). On top of that, this site charges a 0.5% MuloCoin partner fee routed to the ecosystem treasury (see the live config on the Data Status page), so the total fee on an on-curve swap here is 1.75%. MuloCoin then allocates its collected share of those fees 40% / 40% / 20%: creator rewards, treasury, and a Buyback Fund. Buybacks are executed manually as fees accumulate — there is no automatic burn contract, and we don't claim there is.`,
      },
    ],
  },
  {
    title: "Solana staking basics",
    items: [
      {
        q: "How do I stake SOL?",
        a: "Connect a Solana wallet, choose native or liquid staking, review the live quote, and sign the transaction yourself. Our step-by-step guide explains each stage without APY projections.",
        href: "/learn/how-to-stake-sol",
        hrefLabel: "Read the staking guide →",
      },
      {
        q: "What is the difference between mSOL and JitoSOL?",
        a: "Both are liquid staking tokens that represent staked SOL, but they come from different providers with different fee settings, exit routes, and liquidity. Our comparison uses live mainnet pool data.",
        href: "/learn/msol-vs-jitosol",
        hrefLabel: "Compare mSOL and JitoSOL →",
      },
      {
        q: "Should I use native or liquid staking?",
        a: "Native staking gives you direct validator control and an on-chain stake account. Liquid staking gives you a token you can hold or use in supported apps. The right choice depends on control, flexibility, and risk.",
        href: "/learn/native-vs-liquid-staking-solana",
        hrefLabel: "Read the comparison →",
      },
      {
        q: "Is staking SOL safe?",
        a: "No staking is risk-free. Our safety guide covers custody, validator performance, provider contracts, liquidity, and withdrawal timing in plain English.",
        href: "/learn/is-staking-sol-safe",
        hrefLabel: "Read the safety guide →",
      },
      {
        q: "How do Solana staking rewards work?",
        a: "Native rewards are paid per epoch into a stake account. Liquid staking rewards mainly show up as a change in the token's SOL exchange rate. MuloCoin shows measured data, never a projected APY.",
        href: "/learn/solana-staking-rewards-explained",
        hrefLabel: "Read the rewards explainer →",
      },
    ],
  },
  {
    title: "Trust & verification",
    items: [
      {
        q: "Is MuloCoin a scam or legit?",
        a: "MuloCoin is a fair-launch pump.fun memecoin on Solana — not a mint-or-freeze rug. The factual checks anyone can run: mint authority is renounced on-chain (supply fixed at 1,000,000,000 MULO, nobody can print more), freeze authority is unset (nobody can lock your wallet), the token is a standard pump.fun Token-2022 issuance with no custom contract of ours to hide functions in, and RugCheck's live dashboard scan shows 100/100 with zero flagged risks at the time of writing. This site is non-custodial: your wallet signs every swap, and MuloCoin never holds your funds or seed phrase. Honest risks remain and we state them plainly: liquidity is thin at this early stage, the creator wallet holds a disclosed share of circulating supply (see the treasury page), there is no formal third-party audit, the team is anonymous, and memecoin prices are volatile and can fall to zero. Verify the mint, authorities and holders yourself on Solscan and RugCheck before buying, and never risk money you cannot afford to lose. Not financial advice.",
        href: "/verify",
        hrefLabel: "Verify everything yourself →",
      },
      {
        q: "How do I know this isn't a rug?",
        a: `Run the five checks yourself: mint authority, freeze authority, holder concentration, third-party risk score, and liquidity. Every check on our site links to its live on-chain source. RugCheck shows our live risk score on the dashboard — currently 100/100 with zero flagged risks, the mint renounced and freeze unset.`,
        href: "/rug-check",
        hrefLabel: "Open the verification guide →",
      },
      {
        q: "Who controls the mint? Can more tokens be created?",
        a: `No one. ${MULOCOIN.name}'s mint authority is renounced on-chain, so no new tokens can ever be minted. The total supply is fixed at 1,000,000,000. You can verify this directly on Solscan.`,
        href: `https://solscan.io/token/${MULOCOIN.mint}`,
        hrefLabel: "Verify on Solscan ↗",
      },
      {
        q: "Can your team freeze my tokens?",
        a: "No. The freeze authority is unset, so nobody can lock or freeze wallets. Verified on-chain via Solscan.",
        href: `https://solscan.io/token/${MULOCOIN.mint}`,
        hrefLabel: "Verify on Solscan ↗",
      },
      {
        q: "What is the trust receipt?",
        a: "A live, screenshot-ready snapshot of every check — RugCheck score, authorities, holder concentration, creator holdings, curve progress and supply — generated in real time and ready to share.",
        href: "/trust-receipt",
        hrefLabel: "Get your receipt →",
      },
      {
        q: "Do you hold my funds? Can my account be locked or frozen?",
        a: "No — there is nothing to lock. This site is non-custodial: it holds no deposits, keeps no account balances, and cannot freeze anything. Swaps execute directly between your wallet and the on-chain curve, which you sign yourself, and sells work the same way as buys. Anyone demanding a fee to 'unlock' funds is not us.",
        href: "/trade",
        hrefLabel: "See how trading works →",
      },
      {
        q: "Why do AI search results warn about MuloCoin?",
        a: "Google's AI writes a generic risk summary for any new token name. Here is the factual version. Standard pump.fun program — there is no custom token contract of ours to audit, and no formal third-party audit has been published. No paid or incentivised reviews are published either; the only figures we show are live on-chain reads and third-party scanner output. The team is intentionally anonymous — no named founder or company is published. The verifiable substitute is on-chain: the fee wallet and buyback vault are public Solana addresses, so every movement is auditable, and the official X, Telegram and Discord channels are listed on /verify. This dashboard holds no deposits and your wallet signs every transaction. Operated from the United States: not a registered broker-dealer, exchange or investment adviser, and $MULO is not registered with the SEC or CFTC. Verify it yourself on /verify. Not financial advice.",
        href: "/verify",
        hrefLabel: "Verify everything yourself →",
      },
    ],
  },
  {
    title: "Tokenomics",
    items: [
      {
        q: "What is the total supply and how is it allocated?",
        a: `Total supply is fixed at ${MULOCOIN.totalSupply.toLocaleString("en-US")} ${MULOCOIN.symbol} (6 decimals, Token-2022). 79.31% flows to the bonding curve for public trading, and 20.69% is the ecosystem pool.`,
      },
      {
        q: "Where did the 20.69% ecosystem pool come from?",
        a: "It is allocated out of the total fixed supply alongside the curve share. Details are shown on the Tokenomics page with live balances.",
        href: "/tokenomics",
        hrefLabel: "View Tokenomics →",
      },
      {
        q: "Are tokens burned?",
        a: `Currently no automatic burn contract exists. The Buyback Fund (20% of the ecosystem's fee allocation) buys back tokens manually as fees accumulate and removes them from circulation where the team decides to execute it. We state this plainly rather than claiming a perpetual burn.`,
      },
    ],
  },
  {
    title: "Bonding curve & liquidity",
    items: [
      {
        q: "What is the bonding curve?",
        a: `A pump.fun-style curve that sets the price from real buy/sell supply and demand. The curve starts at zero and gains liquidity as people trade. ${MULOCOIN.graduationTargetSol} SOL of virtual reserves is the graduation target.`,
      },
      {
        q: "Why is curve progress low if people are buying?",
        a: `Progress is measured against the curve's virtual reserves (${MULOCOIN.graduationTargetSol} SOL target), not just the real SOL deposited. That's why progress percentage can look small even while the price ticks up — it's a feature of the model, not a bug.`,
        href: "/analytics",
        hrefLabel: "Check current progress →",
      },
      {
        q: "What happens at graduation?",
        a: "When the curve hits its target, liquidity is deposited into a PumpSwap pool and the LP tokens are burned — no one, including the creator, can ever withdraw the pool.",
        href: "/tokenomics",
        hrefLabel: "Read the liquidity explainer →",
      },
      {
        q: "Does MULO go up automatically when Solana (SOL) goes up?",
        a: `No. SOL provides the network, the trading pair and the attention — but MULO's price on the curve is set by MULO's own buy/sell demand. A rising SOL can help by drawing more people and liquidity to Solana tokens, and the USD value of your MULO can rise even if MULO's SOL price stays flat, because MULO is priced against SOL. But SOL going up does not guarantee MULO goes up: every buy moves the curve price up, every sell pulls it down. MULO's own demand decides MULO's market price.`,
        href: "/trade",
        hrefLabel: "Trade MULO on the curve →",
      },
    ],
  },
  {
    title: "Wallet & safety",
    items: [
      {
        q: "Will MULO work in my wallet?",
        a: "Yes. MULO is a Token-2022 (Token Extensions) token, supported by Phantom and Solflare. If your wallet can't display it, import the token address manually.",
      },
      {
        q: "Does anyone ever ask for my seed phrase?",
        a: "Never. Not on our site, not on Telegram, not on Discord. Anyone asking for your seed phrase is a scammer pretending to be us. Report and block them.",
        href: "/contact",
        hrefLabel: "Report to us →",
      },
      {
        q: "How do I see my holdings?",
        a: "Connect your wallet — the Portfolio page shows your MULO balance, value and transaction history.",
        href: "/portfolio",
        hrefLabel: "Open Portfolio →",
      },
    ],
  },
];

export default function FaqPage() {
  // Structured data for crawlers, generated from the same source as the
  // visible Q&A so the two can never disagree.
  const faqJsonLd = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: FAQ_GROUPS.flatMap((group) =>
      group.items.map((item) => ({
        "@type": "Question",
        name: item.q,
        acceptedAnswer: { "@type": "Answer", text: item.a },
      }))
    ),
  };
  return (
    <div className="space-y-12 md:space-y-16">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(faqJsonLd).replace(/</g, "\\u003c"),
        }}
      />
      {/* Hero */}
      <section className="text-center max-w-3xl mx-auto">
        <p className="text-[0.65rem] font-bold uppercase tracking-[0.35em] text-gold-strong">
          FAQ
        </p>
        <h1 className="mt-5 text-4xl md:text-5xl font-black leading-tight text-white">
          Straight answers
        </h1>
        <p className="mt-4 text-sm md:text-base muted-text leading-relaxed max-w-2xl mx-auto">
          No hype, no vague marketing. If we can&apos;t back a claim, we say so
          — and we link the on-chain source for everything we do claim.
        </p>
        <Link
          href="/learn"
          className="mt-3 inline-block text-xs font-semibold text-gold-strong hover:underline"
        >
          Browse all learning guides →
        </Link>
      </section>

      {/* Groups */}
      {FAQ_GROUPS.map((group) => (
        <section key={group.title}>
          <p className="text-[0.65rem] font-bold uppercase tracking-[0.35em] text-gold-strong mb-3">
            {group.title}
          </p>
          <div className="mt-4 space-y-3">
            {group.items.map((item) => (
              <div key={item.q} className="glass-card p-5">
                <h3 className="text-sm md:text-base font-bold text-foreground">
                  {item.q}
                </h3>
                <p className="mt-2 text-[0.85rem] muted-text leading-relaxed max-w-4xl">
                  {item.a}
                </p>
                {item.href && (
                  <Link
                    href={item.href}
                    target={item.href.startsWith("http") ? "_blank" : undefined}
                    rel={item.href.startsWith("http") ? "noopener noreferrer" : undefined}
                    className="mt-3 inline-flex text-xs font-semibold gold-text hover:text-gold-strong transition-colors"
                  >
                    {item.hrefLabel ?? item.href}
                  </Link>
                )}
              </div>
            ))}
          </div>
        </section>
      ))}

      {/* Not answered? */}
      <section className="rounded-2xl border border-emerald-500/20 bg-emerald-500/[0.05] px-6 md:px-10 py-10 text-center">
        <p className="text-[0.65rem] font-bold uppercase tracking-[0.35em] text-gold-strong mb-3">
          Not answered?
        </p>
        <h3 className="text-2xl md:text-3xl font-black uppercase tracking-wide text-white leading-tight">
          Ask a real human
        </h3>
        <p className="mt-3 text-sm muted-text leading-relaxed max-w-2xl mx-auto">
          Everything else on this site is verified on the{" "}
          <Link href="/status" className="gold-text hover:text-gold-strong">
            Data Status page
          </Link>
          . For the rest, we&apos;re one tap away.
        </p>
        <Link
          href="/contact"
          className="mt-6 inline-flex items-center justify-center rounded-full bg-[#25D366] px-10 py-3.5 text-sm font-black tracking-widest text-white shadow-lg shadow-emerald-900/40 transition-colors hover:bg-[#1ebe5b]"
        >
          CONTACT US
        </Link>
      </section>
    </div>
  );
}