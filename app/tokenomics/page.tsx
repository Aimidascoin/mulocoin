import type { Metadata } from "next";
import Link from "next/link";
import { buildPageMetadata } from "@/lib/seo";
import { JsonLd } from "@/components/seo/JsonLd";
import { MULOCOIN } from "@/lib/mulocoin";
import { LiveSupplyPanel } from "@/components/dashboard/LiveSupplyPanel";
import {
  fetchVerifiedSnapshot,
  initialSupplyFromSnapshot,
} from "@/services/site/verified";

export const metadata: Metadata = buildPageMetadata({
  title: "MuloCoin Tokenomics | MULO Supply and Token Information",
  description:
    "MuloCoin ($MULO) tokenomics: supply, bonding curve, fees, treasury, buyback and token information on Solana. Live data is sourced from on-chain integrations.",
  path: "/tokenomics",
  keywords: [
    "MuloCoin tokenomics",
    "MULO supply",
    "MULO token information",
    "Solana tokenomics",
  ],
});

// Seeded supply numbers regenerate at most every 60s (like /status).
export const revalidate = 60;

function Eyebrow({ children }: { children: React.ReactNode }) {
  return (
    <p className="text-[0.65rem] font-bold uppercase tracking-[0.35em] text-gold-strong">
      {children}
    </p>
  );
}

function SectionTitle({ children }: { children: React.ReactNode }) {
  return (
    <h2 className="text-2xl md:text-3xl font-black uppercase tracking-wide gold-gradient-text leading-tight">
      {children}
    </h2>
  );
}

const ALLOCATION = [
  {
    label: "Bonding Curve",
    pct: "79.31%",
    amount: "793,100,000",
    color: "bg-gold",
    description:
      "Available for public purchase on the pump.fun bonding curve. As buyers purchase MULO with SOL, tokens move from the curve to holders. When the curve reaches 85 SOL, it graduates to a PumpSwap AMM pool.",
  },
  {
    label: "Launch Reserve",
    pct: "20.69%",
    amount: "206,900,000",
    color: "bg-sky-400",
    description:
      "Held by the pump.fun protocol as the launch reserve. These tokens are allocated to the liquidity pool at graduation (PumpSwap migration) and are not available for purchase on the bonding curve.",
  },
];

const FEE_SPLIT = [
  { label: "Creator Rewards", pct: "40%", wallet: "Creator fee wallet" },
  { label: "Treasury", pct: "40%", wallet: "Ecosystem treasury" },
  { label: "Buyback Fund", pct: "20%", wallet: "Ecosystem-operated fund" },
];

const KEY_FACTS = [
  { label: "Token Name", value: "MuloCoin" },
  { label: "Ticker", value: "$MULO" },
  { label: "Blockchain", value: "Solana (Mainnet Beta)" },
  { label: "Token Standard", value: "Token-2022 (Token Extensions Program)" },
  { label: "Decimals", value: "6" },
  { label: "Total Supply", value: "1,000,000,000 MULO" },
  { label: "Mint Address", value: "CrW8SUAiL7hvCTkKL4esWyTE5XiqANZZo5sW3GXQpump" },
  { label: "Launch Platform", value: "pump.fun" },
  { label: "Vesting", value: "None — all tokens are immediately available per allocation" },
];

export default async function TokenomicsPage() {
  const initialSupply = initialSupplyFromSnapshot(await fetchVerifiedSnapshot());
  return (
    <div className="space-y-12 md:space-y-16">
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "WebPage",
          name: "MuloCoin Tokenomics | MULO Supply and Token Information",
          url: "https://www.mulocoin.online/tokenomics",
          isPartOf: { "@type": "WebSite", name: "MuloCoin", url: "https://www.mulocoin.online/" },
        }}
        id="tokenomics-webpage-jsonld"
      />
      {/* Hero */}
      <section className="text-center max-w-3xl mx-auto">
        <Eyebrow>Tokenomics</Eyebrow>
        <h1 className="mt-5 text-4xl md:text-5xl font-black leading-tight gold-gradient-text">
          MULO TOKENOMICS
        </h1>
        <p className="mt-4 text-sm md:text-base muted-text leading-relaxed max-w-2xl mx-auto">
          MuloCoin is a fair-launch community token on Solana. 100% of the total
          supply was allocated through a public bonding curve — no presale, no
          team allocation, no vesting.
        </p>
      </section>

      {/* Key Facts */}
      <section>
        <Eyebrow>Token Overview</Eyebrow>
        <SectionTitle>Key Facts</SectionTitle>
        <div className="mt-6 glass-card p-6 md:p-8">
          <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-8 gap-y-4">
            {KEY_FACTS.map((fact) => (
              <div
                key={fact.label}
                className="flex flex-col sm:flex-row sm:items-baseline gap-1 sm:gap-3 py-2 border-b border-white/5 last:border-0"
              >
                <dt className="text-xs font-semibold uppercase tracking-widest muted-text shrink-0 sm:w-40">
                  {fact.label}
                </dt>
                <dd className="text-sm font-semibold text-foreground break-all">
                  {fact.value}
                </dd>
              </div>
            ))}
          </dl>
        </div>
      </section>

      {/* Supply Distribution */}
      <section>
        <Eyebrow>Supply Distribution</Eyebrow>
        <SectionTitle>Token Allocation</SectionTitle>
        <p className="mt-3 text-sm muted-text max-w-3xl leading-relaxed">
          The entire 1,000,000,000 MULO supply was minted at creation and split
          between two allocations — both governed by the pump.fun protocol.
        </p>

        {/* Visual bar */}
        <div className="mt-6 h-5 rounded-full overflow-hidden flex border border-white/10">
          <div
            className="bg-gold h-full flex items-center justify-center text-[0.6rem] font-bold text-black"
            style={{ width: "79.31%" }}
          >
            79.31%
          </div>
          <div
            className="bg-sky-400 h-full flex items-center justify-center text-[0.6rem] font-bold text-black"
            style={{ width: "20.69%" }}
          >
            20.69%
          </div>
        </div>

        <div className="mt-6 grid grid-cols-1 md:grid-cols-2 gap-4">
          {ALLOCATION.map((a) => (
            <div key={a.label} className="glass-card p-6">
              <div className="flex items-center gap-3 mb-3">
                <div className={`h-3 w-3 rounded-full ${a.color}`} />
                <h3 className="text-sm font-bold uppercase tracking-widest">
                  {a.label}
                </h3>
              </div>
              <p className="text-3xl font-black tabular-nums text-foreground">
                {a.pct}
              </p>
              <p className="text-sm muted-text mt-1 tabular-nums">
                {a.amount} MULO
              </p>
              <p className="text-xs muted-text leading-relaxed mt-3">
                {a.description}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* Bonding Curve Explanation */}
      <section>
        <Eyebrow>Bonding Curve</Eyebrow>
        <SectionTitle>How It Works</SectionTitle>
        <div className="mt-6 glass-card p-6 md:p-8 space-y-4 text-sm muted-text leading-relaxed">
          <p>
            MuloCoin launched via{" "}
            <span className="text-foreground font-semibold">pump.fun</span>, a
            fair-launch bonding curve platform on Solana. There was no presale,
            no private allocation, and no team tokens reserved outside the
            bonding curve mechanism.
          </p>
          <p>
            <span className="text-foreground font-semibold">Phase 1 — Bonding Curve:</span>{" "}
            793,100,000 MULO are available for purchase at a dynamically
            increasing price. As buyers swap SOL for MULO, the price rises along
            the curve. Anyone can buy or sell at any time during this phase.
          </p>
          <p>
            <span className="text-foreground font-semibold">Phase 2 — Graduation:</span>{" "}
            When the bonding curve pool reaches{" "}
            <span className="text-gold-strong font-semibold">85 SOL</span>, the
            curve &quot;graduates&quot; — all remaining curve tokens plus the
            launch reserve are deposited into a PumpSwap AMM liquidity pool. The
            LP tokens are burned, making the liquidity permanent and
            non-withdrawable.
          </p>
          <p>
            <span className="text-foreground font-semibold">Current Status:</span>{" "}
            MuloCoin is currently in Phase 1 (bonding curve). The pool has not
            yet reached the 85 SOL graduation target.
          </p>
        </div>
      </section>

      {/* Trading Fees */}
      <section>
        <Eyebrow>Fee Structure</Eyebrow>
        <SectionTitle>Trading Fees</SectionTitle>
        <p className="mt-3 text-sm muted-text max-w-3xl leading-relaxed">
          On-chain swap fees on the bonding curve are governed by the pump.fun
          protocol and accumulate to the token&apos;s fee wallet. Trades placed
          through this site also carry a MuloCoin partner fee. The MuloCoin
          ecosystem routes its collected earnings 40 / 40 / 20 as follows:
        </p>
        <p className="mt-3 text-xs muted-text max-w-3xl leading-relaxed">
          <span className="text-foreground font-semibold">Total on-curve fee: 1.75%.</span>{" "}
          This is the pump.fun protocol fee of 1.25% — 0.30% to the coin&apos;s
          creator (the <span className="text-foreground">Creator Rewards</span>{" "}
          line) and 0.95% to the pump.fun protocol — plus a separate 0.5%
          MuloCoin partner fee routed to the ecosystem treasury when trading
          through this dashboard. The 40 / 40 / 20 split below is how the
          MuloCoin ecosystem team allocates its collected earnings once they
          reach the fee vault; the 1.25% protocol fee is documented by pump.fun:
          <a
            className="ml-1 gold-text hover:underline"
            href="https://pump.fun/docs/fees"
            target="_blank"
            rel="noopener noreferrer"
          >
            pump.fun/docs/fees
          </a>
          .
        </p>

        <div className="mt-6 glass-card p-6 md:p-8">
          <div className="space-y-4">
            {FEE_SPLIT.map((fee) => (
              <div
                key={fee.label}
                className="flex items-center gap-4 py-3 border-b border-white/5 last:border-0"
              >
                <span className="text-2xl font-black tabular-nums gold-text w-16 text-right">
                  {fee.pct}
                </span>
                <div>
                  <p className="text-sm font-bold">{fee.label}</p>
                  <p className="text-xs muted-text">{fee.wallet}</p>
                </div>
              </div>
            ))}
          </div>
          <div className="mt-4 pt-4 border-t border-white/5">
            <p className="text-xs muted-text leading-relaxed">
              <span className="text-foreground font-semibold">Creator Rewards (40%)</span>{" "}
              — Accumulated in the creator vault. The token creator can claim
              these rewards at any time.
            </p>
            <p className="text-xs muted-text leading-relaxed mt-2">
              <span className="text-foreground font-semibold">Treasury (40%)</span>{" "}
              — Directed to the protocol treasury wallet for ecosystem
              development, marketing, and community initiatives.
            </p>
            <p className="text-xs muted-text leading-relaxed mt-2">
              <span className="text-foreground font-semibold">Buyback Fund (20%)</span>{" "}
              — A portion of accumulated earnings earmarked for periodic market
              buybacks to support the token. Note: the pump.fun model has no
              on-chain buyback vault — buybacks are executed by the ecosystem
              team as earned fees accumulate. There is no automatic burn contract.
            </p>
          </div>
        </div>
      </section>

      {/* Circulating Supply */}
      <section>
        <Eyebrow>Circulating Supply</Eyebrow>
        <SectionTitle>Supply Breakdown</SectionTitle>
        <p className="mt-3 text-sm muted-text max-w-3xl leading-relaxed">
          The figures below are read live from the Solana blockchain — supply
          moves out of the bonding curve as buyers purchase MULO.
        </p>

        <div className="mt-6">
          <LiveSupplyPanel initialData={initialSupply} />
        </div>

        <div className="mt-6 glass-card p-6 md:p-8 space-y-4 text-sm muted-text leading-relaxed">
          <p>
            At launch, the total supply of{" "}
            <span className="text-foreground font-semibold">
              1,000,000,000 MULO
            </span>{" "}
            was minted to the bonding curve contract. The circulating supply
            changes as follows:
          </p>
          <ul className="space-y-2 list-none">
            <li className="flex gap-3">
              <span className="text-gold mt-0.5">●</span>
              <span>
                <span className="text-foreground font-semibold">Bonding curve tokens</span>{" "}
                enter circulation as users buy MULO with SOL.
              </span>
            </li>
            <li className="flex gap-3">
              <span className="text-sky-400 mt-0.5">●</span>
              <span>
                <span className="text-foreground font-semibold">Launch reserve tokens</span>{" "}
                enter circulation at graduation when deposited into the PumpSwap
                AMM pool.
              </span>
            </li>
            <li className="flex gap-3">
              <span className="text-red-400 mt-0.5">●</span>
              <span>
                <span className="text-foreground font-semibold">Buybacks</span>{" "}
                would permanently remove MULO from circulation via burn. There
                is no automatic burn contract — buybacks are executed manually
                by the ecosystem team when earned fees allow.
              </span>
            </li>
          </ul>
          <p className="text-xs mt-3 pt-3 border-t border-white/5">
            There is no mint authority — no additional MULO tokens can ever be
            created.
          </p>
        </div>
      </section>

      {/* No Vesting */}
      <section>
        <Eyebrow>Vesting</Eyebrow>
        <SectionTitle>No Vesting or Lock-ups</SectionTitle>
        <div className="mt-6 glass-card p-6 md:p-8 text-sm muted-text leading-relaxed space-y-3">
          <p>
            MuloCoin has{" "}
            <span className="text-foreground font-semibold">no vesting schedule</span>,{" "}
            no token lock-ups, and no cliff periods. All tokens are immediately
            available according to their allocation:
          </p>
          <ul className="space-y-2 list-none">
            <li className="flex gap-3">
              <span className="text-gold mt-0.5">●</span>
              <span>Bonding curve tokens — available for purchase immediately.</span>
            </li>
            <li className="flex gap-3">
              <span className="text-sky-400 mt-0.5">●</span>
              <span>
                Launch reserve — released to the PumpSwap pool at graduation.
              </span>
            </li>
            <li className="flex gap-3">
              <span className="text-foreground/60 mt-0.5">●</span>
              <span>
                There is no team allocation, no advisors&apos; allocation, and no
                presale tokens.
              </span>
            </li>
          </ul>
        </div>
      </section>

      {/* On-Chain Verification */}
      <section>
        <Eyebrow>Verify On-Chain</Eyebrow>
        <SectionTitle>On-Chain Verification</SectionTitle>
        <p className="mt-3 text-sm muted-text max-w-3xl leading-relaxed">
          All token data is publicly verifiable on the Solana blockchain. Use
          the links below to confirm supply, holder distribution, and contract
          state.
        </p>
        <div className="mt-6 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {[
            {
              label: "Solana Explorer — Mint",
              href: `https://explorer.solana.com/address/${MULOCOIN.mint}`,
            },
            {
              label: "pump.fun — Token Page",
              href: `https://pump.fun/coin/${MULOCOIN.mint}`,
            },
            {
              label: "DexScreener",
              href: `https://dexscreener.com/solana/${MULOCOIN.mint}`,
            },
            {
              label: "RugCheck — Risk Scan",
              href: `https://rugcheck.xyz/tokens/${MULOCOIN.mint}`,
            },
            {
              label: "BubbleMaps — Holder Map",
              href: `https://bubblemaps.io/solana/token/${MULOCOIN.mint}`,
            },
            {
              label: "GMGN — Smart Money",
              href: `https://gmgn.ai/sol/token/${MULOCOIN.mint}`,
            },
            {
              label: "Jupiter",
              href: `https://jup.ag/swap/SOL-${MULOCOIN.mint}`,
            },
            {
              label: "MuloCoin Dashboard",
              href: "https://www.mulocoin.online",
            },
          ].map((link) => (
            <Link
              key={link.label}
              href={link.href}
              target="_blank"
              rel="noopener noreferrer"
              className="glass-card p-4 flex items-center justify-between group hover:border-gold/30 transition-colors"
            >
              <span className="text-sm font-semibold">{link.label}</span>
              <svg
                className="h-4 w-4 text-muted group-hover:text-gold transition-colors"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M14 5h5v5" />
                <path d="M19 5 10 14" />
                <path d="M19 13v5a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2h5" />
              </svg>
            </Link>
          ))}
        </div>
      </section>

      {/* Disclaimer */}
      <section className="rounded-2xl border border-white/5 bg-white/[0.02] px-6 md:px-10 py-8">
        <Eyebrow>Disclaimer</Eyebrow>
        <p className="mt-4 text-xs muted-text leading-relaxed max-w-4xl">
          This document is for informational purposes only and does not
          constitute financial advice, an offer to sell, or a solicitation of an
          offer to buy any digital asset. MuloCoin is a community-driven token
          with no guaranteed value or return. Digital assets carry risk; never
          invest more than you can afford to lose. All tokenomics are governed by
          the pump.fun protocol smart contracts and the Solana blockchain — no
          individual or entity can alter the token supply or allocation after
          deployment.
        </p>
      </section>

      {/* CTA */}
      <section className="text-center py-8">
        <Link
          href="/"
          className="btn btn-gold px-10 py-3.5 text-xs font-black tracking-[0.25em]"
        >
          EXPLORE MULOCOIN
        </Link>
        <p className="mt-4 text-[0.65rem] muted-text uppercase tracking-widest">
          {MULOCOIN.name} · {MULOCOIN.symbol} · Built on Solana
        </p>
      </section>
    </div>
  );
}
