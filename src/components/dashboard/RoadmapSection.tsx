"use client";

import { Reveal } from "@/components/about/Reveal";

type Status = "completed" | "in_progress" | "planned";

const STATUS_META: Record<
  Status,
  { label: string; className: string; dot?: boolean }
> = {
  completed: {
    label: "Completed",
    className: "bg-emerald-500/10 text-emerald-400 border-emerald-400/30",
  },
  in_progress: {
    label: "In progress",
    className: "bg-gold/10 text-gold-strong border-gold/35",
    dot: true,
  },
  planned: {
    label: "Planned",
    className: "bg-white/[0.04] text-muted border-white/10",
  },
};

const ROADMAP: { status: Status; title: string; text: string }[] = [
  {
    status: "completed",
    title: "Live on-chain dashboard",
    text: "Transparent live tracking of price, bonding curve progress, holders, trades, alerts and analytics — sourced from Solana RPC.",
  },
  {
    status: "completed",
    title: "Trust receipts",
    text: "One-tap, screenshot-ready proof of every on-chain check — mint authority, freeze authority, holder spread, RugCheck risk and third-party scan — each linking back to its live source.",
  },
  {
    status: "completed",
    title: "Verify Official page",
    text: "Anti-impersonation page: the one official mint, official channels, common scam patterns, and a report route — published on every page sidebar and footer.",
  },
  {
    status: "completed",
    title: "GMGN chart + smart-money radar",
    text: "Professional charting plus whale, KOL and smart-wallet signals via the GMGN API.",
  },
  {
    status: "completed",
    title: "Game 2 DBC launcher",
    text: "Launch your own community token on Meteora's Dynamic Bonding Curve — anti-sniper fees, automatic DAMM v2 migration at a fixed SOL threshold, and a permanent LP lock.",
  },
  {
    status: "completed",
    title: "Wallet trading",
    text: "Buy and sell MULO on the bonding curve directly from Phantom and other Solana wallets with live slippage control.",
  },
  {
    status: "completed",
    title: "WhatsApp support",
    text: "Direct access to the MuloCoin team via WhatsApp with one-tap quick questions — buy, verify, receipt help, launch alerts, impersonation reports.",
  },
  {
    status: "completed",
    title: "Open Graph cards",
    text: "Dynamic OG/Twitter cards for every page, plus the trust receipt card — shared links render the brand, not a blank box.",
  },
  {
    status: "in_progress",
    title: "Curve graduation",
    text: "The bonding curve is filling toward its 85 SOL target. On graduation, liquidity migrates to a Meteora DAMM v2 pool with permanent LP lock.",
  },
  {
    status: "planned",
    title: "Post-graduation listings",
    text: "CMC and CoinGecko listing applications are queued; approval requires an active DAMM v2 pool post-migration.",
  },
  {
    status: "planned",
    title: "Community programs",
    text: "Referrals, rewards and community growth initiatives are in design.",
  },
  {
    status: "planned",
    title: "Extended analytics",
    text: "Deeper trade-flow, holder and vault analytics are on the roadmap.",
  },
];

export function RoadmapSection() {
  return (
    <section className="py-4">
      <Reveal>
        <p className="text-[0.65rem] font-bold uppercase tracking-[0.35em] text-gold-strong">
          Roadmap
        </p>
        <h2 className="mt-3 text-2xl font-black uppercase tracking-wide gold-gradient-text md:text-3xl">
          What&apos;s Been Built, What&apos;s Next
        </h2>
        <p className="mt-3 max-w-3xl text-sm muted-text leading-relaxed">
          Ship early, ship honestly. Every item below reflects actual progress —
          completed work is live today.
        </p>
      </Reveal>

      <div className="mt-7 grid grid-cols-1 md:grid-cols-2 gap-3">
        {ROADMAP.map((item, i) => {
          const meta = STATUS_META[item.status];
          return (
            <Reveal key={item.title} style={{ transitionDelay: `${i * 50}ms` }}>
              <div className="glass-card h-full p-5">
                <div className="flex items-center justify-between gap-3 mb-3">
                  <h3 className="text-sm font-bold">{item.title}</h3>
                  <span
                    className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[0.6rem] font-bold uppercase tracking-wider ${meta.className}`}
                  >
                    {meta.dot && (
                      <span className="pulse-dot h-1.5 w-1.5 rounded-full bg-current" />
                    )}
                    {meta.label}
                  </span>
                </div>
                <p className="text-xs muted-text leading-relaxed">{item.text}</p>
              </div>
            </Reveal>
          );
        })}
      </div>
    </section>
  );
}