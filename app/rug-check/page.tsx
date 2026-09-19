import type { Metadata } from "next";
import Link from "next/link";
import { MULOCOIN } from "@/lib/mulocoin";
import { WhatsAppIcon } from "@/components/ui/icons";

export const metadata: Metadata = {
  title: "How to Check If It's a Rug — MuloCoin Verification Guide",
  description:
    "A step-by-step guide for skeptics and new buyers: how to verify MuloCoin ($MULO) on-chain, check mint authority, freeze authority, holder concentration, and third-party risk scores before trading.",
};

const MINT = MULOCOIN.mint;

const CHECKS = [
  {
    step: 1,
    title: "Is the mint authority renounced?",
    why: "If someone still holds mint authority, they can create unlimited new tokens — the ultimate rug. Renounced means no one can ever mint more.",
    how: "Open the MuloCoin mint on Solana Explorer or Solscan and look at the 'Mint Authority' field. If it's blank/null, it's renounced.",
    liveLink: "/",
    liveLabel: "View on Trust Ledger (homepage)",
    explorerLink: `https://solscan.io/token/${MINT}`,
    explorerLabel: "Verify on Solscan",
  },
  {
    step: 2,
    title: "Is freeze authority disabled?",
    why: "Freeze authority lets someone lock your wallet and prevent you from selling. A legitimate token won't have this set.",
    how: "Same page as above — look for 'Freeze Authority'. If blank/null, no one can freeze your tokens.",
    liveLink: "/",
    liveLabel: "View on Trust Ledger",
    explorerLink: `https://solscan.io/token/${MINT}`,
    explorerLabel: "Verify on Solscan",
  },
  {
    step: 3,
    title: "Are top holders spread out?",
    why: "If one wallet holds 40%+ of supply, they can dump and crash the price. A healthy distribution means no single holder controls the market.",
    how: "Check the HoldersWidget on the dashboard (top 10 accounts with Solscan links) or use BubbleMaps for a visual map.",
    liveLink: "/#holders",
    liveLabel: "View Holders on Dashboard",
    explorerLink: `https://bubblemaps.io/solana/token/${MINT}`,
    explorerLabel: "Visual map on BubbleMaps",
  },
  {
    step: 4,
    title: "What does the third-party risk scan say?",
    why: "Independent scanners (RugCheck, DexScreener) analyze on-chain data and flag known rug patterns — honeypots, hidden fees, suspicious authority.",
    how: "Run a scan on RugCheck (risk score) and DexScreener (risk tab). A score near 100/100 with no flagged risks is the best outcome.",
    liveLink: "/",
    liveLabel: "View Third-Party Risk Screens",
    explorerLink: `https://rugcheck.xyz/tokens/${MINT}`,
    explorerLabel: "Full RugCheck report",
  },
  {
    step: 5,
    title: "Is the liquidity locked?",
    why: "If liquidity can be withdrawn, the creator can pull the pool and leave holders with worthless tokens. Locked/burned liquidity means the pool is permanent.",
    how: "For MULO, the bonding curve holds all liquidity until graduation (85 SOL), then auto-deposits into a PumpSwap pool and burns the LP tokens. No one — including the creator — can withdraw it.",
    liveLink: "/",
    liveLabel: "View Bonding Curve Progress",
    explorerLink: `https://rugcheck.xyz/tokens/${MINT}`,
    explorerLabel: "RugCheck LP lock status",
  },
];

const SIXTY_SEC = [
  {
    n: 1,
    label: "Mint renounced?",
    check: "No one can mint more",
    target: "Solscan",
    href: `https://solscan.io/token/${MINT}`,
  },
  {
    n: 2,
    label: "Freeze unset?",
    check: "No one can lock you in",
    target: "Solscan",
    href: `https://solscan.io/token/${MINT}`,
  },
  {
    n: 3,
    label: "Holders spread?",
    check: "Ownership not highly concentrated",
    target: "Dashboard",
    href: "/#holders",
  },
  {
    n: 4,
    label: "Risk scan clean?",
    check: "RugCheck near 100/100",
    target: "RugCheck",
    href: `https://rugcheck.xyz/tokens/${MINT}`,
  },
  {
    n: 5,
    label: "Liquidity locked?",
    check: "Curve-locked, can't pull",
    target: "Curve",
    href: "/",
  },
];

const QUICK_LINKS = [
  {
    label: "MuloCoin Dashboard — Trust Ledger",
    href: "/",
    description: "Live mint authority, freeze, creator holding, RugCheck score, non-pool share",
  },
  {
    label: "Solscan — Mint Account",
    href: `https://solscan.io/token/${MINT}`,
    description: "Raw on-chain mint data: authority, supply, holders",
  },
  {
    label: "RugCheck — Risk Scan",
    href: `https://rugcheck.xyz/tokens/${MINT}`,
    description: "Automated risk analysis: honeypot, authority, LP",
  },
  {
    label: "BubbleMaps — Holder Map",
    href: `https://bubblemaps.io/solana/token/${MINT}`,
    description: "Visual concentration map of all token holders",
  },
  {
    label: "DexScreener — Risk Tab",
    href: `https://dexscreener.com/solana/${MINT}`,
    description: "Liquidity analysis, trade history, risk flags",
  },
  {
    label: "Honeypot.is — Sell Check",
    href: `https://honeypot.is/Solana/${MINT}`,
    description: "Verifies you can actually sell the token",
  },
];

function CheckCard({
  step,
  title,
  why,
  how,
  liveLink,
  liveLabel,
  explorerLink,
  explorerLabel,
}: (typeof CHECKS)[number]) {
  return (
    <div className="glass-card p-6">
      <div className="flex items-start gap-4">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-gold/30 bg-gold/10 text-sm font-black gold-text">
          {step}
        </span>
        <div className="min-w-0">
          <h3 className="text-base font-bold text-foreground">{title}</h3>
          <p className="mt-2 text-sm muted-text leading-relaxed">{why}</p>
          <p className="mt-2 text-sm text-foreground/80 leading-relaxed">{how}</p>
          <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1">
            <Link
              href={liveLink}
              className="inline-flex items-center gap-1 text-xs font-semibold gold-text hover:text-gold-strong transition-colors"
            >
              {liveLabel} →
            </Link>
            <a
              href={explorerLink}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 text-xs font-semibold muted-text hover:text-gold-strong transition-colors"
            >
              {explorerLabel} ↗
            </a>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function RugCheckGuidePage() {
  return (
    <div className="space-y-12 md:space-y-16">
      {/* Hero */}
      <section className="text-center max-w-3xl mx-auto">
        <p className="text-[0.65rem] font-bold uppercase tracking-[0.35em] text-gold-strong">
          Verification Guide
        </p>
        <h1 className="mt-5 text-4xl md:text-5xl font-black leading-tight text-white">
          How to check if it&apos;s a rug
        </h1>
        <p className="mt-4 text-sm md:text-base muted-text leading-relaxed max-w-2xl mx-auto">
          You&apos;re right to ask. Here&apos;s exactly how to verify MULO
          yourself — every check links to its live on-chain source. If any check
          fails, walk away.
        </p>
      </section>

      {/* 60-second summary */}
      <section>
        <div className="rounded-2xl border border-white/5 bg-white/[0.02] px-5 md:px-8 py-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-[0.65rem] font-bold uppercase tracking-[0.35em] text-gold-strong">
              Verify in 60 seconds
            </p>
            <p className="text-[0.65rem] muted-text">
              All 5 checks link to live on-chain sources
            </p>
          </div>
          <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
            {SIXTY_SEC.map((c) =>
              c.href.startsWith("http") ? (
                <a
                  key={c.n}
                  href={c.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="glass-card p-3.5 flex flex-col gap-1 group hover:border-gold/30 transition-colors"
                >
                  <span className="text-gold-strong text-[0.68rem] font-black">
                    {c.n}. {c.label}
                  </span>
                  <span className="text-[0.68rem] muted-text">
                    {c.check} — <span className="text-foreground/70">{c.target} ↗</span>
                  </span>
                </a>
              ) : (
                <Link
                  key={c.n}
                  href={c.href}
                  className="glass-card p-3.5 flex flex-col gap-1 group hover:border-gold/30 transition-colors"
                >
                  <span className="text-gold-strong text-[0.68rem] font-black">
                    {c.n}. {c.label}
                  </span>
                  <span className="text-[0.68rem] muted-text">
                    {c.check} — <span className="text-foreground/70">{c.target} →</span>
                  </span>
                </Link>
              )
            )}
          </div>
        </div>
      </section>

      {/* The 5 Checks */}
      <section>
        <p className="text-[0.65rem] font-bold uppercase tracking-[0.35em] text-gold-strong mb-3">
          The 5 checks
        </p>
        <h2 className="text-2xl md:text-3xl font-black uppercase tracking-wide gold-gradient-text leading-tight">
          Before you trade
        </h2>
        <div className="mt-6 space-y-4">
          {CHECKS.map((check) => (
            <CheckCard key={check.step} {...check} />
          ))}
        </div>
      </section>

      {/* Quick Links */}
      <section>
        <p className="text-[0.65rem] font-bold uppercase tracking-[0.35em] text-gold-strong mb-3">
          Quick links
        </p>
        <h2 className="text-2xl md:text-3xl font-black uppercase tracking-wide gold-gradient-text leading-tight">
          Verify MULO yourself
        </h2>
        <div className="mt-6 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {QUICK_LINKS.map((link) => (
            <Link
              key={link.label}
              href={link.href}
              target={link.href.startsWith("http") ? "_blank" : undefined}
              rel={link.href.startsWith("http") ? "noopener noreferrer" : undefined}
              className="glass-card p-4 flex flex-col gap-1 group hover:border-gold/30 transition-colors"
            >
              <span className="text-sm font-bold text-foreground group-hover:text-gold-strong transition-colors">
                {link.label}
              </span>
              <span className="text-[0.68rem] muted-text leading-relaxed">
                {link.description}
              </span>
            </Link>
          ))}
        </div>
      </section>

      {/* Ask us */}
      <section className="rounded-2xl border border-emerald-500/20 bg-emerald-500/[0.05] px-6 md:px-10 py-10 text-center">
        <p className="text-[0.65rem] font-bold uppercase tracking-[0.35em] text-gold-strong mb-3">
          Still checking?
        </p>
        <h3 className="text-2xl md:text-3xl font-black uppercase tracking-wide text-white leading-tight">
          Ask us directly on WhatsApp
        </h3>
        <p className="mt-3 text-sm muted-text leading-relaxed max-w-2xl mx-auto">
          A real human on the MuloCoin team will walk you through any check —
          no scripted answers, link the on-chain source for everything.
        </p>
        <a
          href={`https://wa.me/27712836773?text=${encodeURIComponent(
            "Hi MuloCoin team — I'm running your rug-check guide on $MULO and still have a question after verifying on-chain. Can you help?"
          )}`}
          target="_blank"
          rel="noopener noreferrer"
          className="mt-6 inline-flex items-center gap-3 rounded-full bg-[#25D366] px-10 py-3.5 text-sm font-black tracking-widest text-white shadow-lg shadow-emerald-900/40 transition-colors hover:bg-[#1ebe5b]"
        >
          <WhatsAppIcon className="h-5 w-5" />
          ASK US ON WHATSAPP
        </a>
      </section>

      {/* Disclaimer */}
      <section className="rounded-2xl border border-white/5 bg-white/[0.02] px-6 md:px-10 py-8">
        <p className="text-[0.65rem] font-bold uppercase tracking-[0.35em] text-gold-strong mb-3">
          Disclaimer
        </p>
        <p className="text-xs muted-text leading-relaxed max-w-4xl">
          This guide is for educational purposes only and does not constitute
          financial advice. Rug detection is inherently imperfect — no checklist
          can guarantee safety. MuloCoin is a community-driven token with no
          guaranteed value or return. Digital assets carry risk; never invest more
          than you can afford to lose. All data on this page links to third-party
          services and the Solana blockchain — verify everything yourself.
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