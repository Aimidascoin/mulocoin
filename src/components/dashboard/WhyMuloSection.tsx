"use client";

import Link from "next/link";
import { Reveal } from "@/components/about/Reveal";
import { Button } from "@/components/ui/Button";
import { ChartIcon, RocketIcon, ShieldIcon, VaultIcon } from "@/components/ui/icons";

const PILLARS = [
  {
    icon: ShieldIcon,
    title: "Fair launch",
    text: "No presale, no private round, no team allocation. The entire supply entered through a public bonding curve on pump.fun — everyone buys and sells at the same on-chain price.",
  },
  {
    icon: ChartIcon,
    title: "Bonding curve",
    text: "MULO's price starts low and rises as demand grows on the curve. The full curve and current price are visible on-chain before you trade — early participation is transparent.",
  },
  {
    icon: RocketIcon,
    title: "Graduation",
    text: "At 85 SOL the curve graduates: remaining tokens are deposited into a PumpSwap AMM pool and the liquidity is burned — permanent on-chain liquidity, no rug switch.",
  },
  {
    icon: VaultIcon,
    title: "Buyback vault",
    text: "Every curve swap carries the pump.fun fee of 1.25% — 0.30% creator fee and 0.95% protocol fee — plus a 0.5% MuloCoin partner fee on swaps placed through this site (1.75% total on-curve). 20% of the ecosystem share is earmarked for buybacks: the team converts it into buybacks as fees accumulate, progressively reducing the circulating supply — tracked openly, with no automatic burn contract.",
  },
];

export function WhyMuloSection() {
  return (
    <section id="why-mulo" className="scroll-mt-24 py-4">
      <Reveal>
        <p className="text-[0.65rem] font-bold uppercase tracking-[0.35em] text-gold-strong">
          Why MuloCoin?
        </p>
        <h2 className="mt-3 text-2xl font-black uppercase tracking-wide gold-gradient-text md:text-3xl">
          The Idea in Plain English
        </h2>
        <p className="mt-3 max-w-3xl text-sm muted-text leading-relaxed">
          If you&apos;re new to MULO, this is everything you need to understand
          before your first trade — written for buyers, not for hype.
        </p>
      </Reveal>

      <div className="mt-7 grid grid-cols-1 md:grid-cols-2 gap-3">
        {PILLARS.map((pillar, i) => (
          <Reveal key={pillar.title} style={{ transitionDelay: `${i * 60}ms` }}>
            <div className="glass-card h-full p-5">
              <div className="flex items-center gap-3 mb-3">
                <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-gold/10 border border-gold/25 text-gold-strong">
                  <pillar.icon className="h-5 w-5" />
                </span>
                <h3 className="text-sm font-bold uppercase tracking-widest">
                  {pillar.title}
                </h3>
              </div>
              <p className="text-xs muted-text leading-relaxed">{pillar.text}</p>
            </div>
          </Reveal>
        ))}
      </div>

      <Reveal>
        <div className="mt-7 flex flex-col items-start gap-4 rounded-2xl border border-white/5 bg-white/[0.02] px-5 py-6 md:flex-row md:items-center md:justify-between">
          <p className="max-w-2xl text-xs muted-text leading-relaxed">
            <span className="font-semibold text-foreground">Not financial advice.</span>{" "}
            MULO is a community token — value can move in either direction.
            Always read the{" "}
            <Link
              href="/risk-disclosure"
              className="text-gold-strong underline underline-offset-2 hover:text-gold"
            >
              risk disclosure
            </Link>{" "}
            and never invest more than you can afford to lose.
          </p>
          <Link href="/trade" className="shrink-0">
            <Button variant="gold">Trade MULO</Button>
          </Link>
        </div>
      </Reveal>
    </section>
  );
}