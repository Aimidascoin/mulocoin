"use client";

import Image from "next/image";
import Link from "next/link";
import { Button } from "@/components/ui/Button";
import { StatCard } from "@/components/ui/StatCard";
import { AnimatedNumber } from "@/components/ui/AnimatedNumber";
import { FlashValue } from "@/components/ui/FlashValue";
import { useMarketData } from "@/hooks/useMarketData";
import { useBondingCurve } from "@/hooks/useBondingCurve";
import { useHolders } from "@/hooks/useHolders";
import {
  formatSolShort,
  formatNumber,
  formatCompact,
} from "@/lib/formatting";

export function Hero() {
  const { data: market } = useMarketData();
  const { data: curve } = useBondingCurve();
  const { data: holders } = useHolders();

  const priceReady = market.status === "ready" && market.priceUsd !== null;
  const sourceLabel =
    market.source === "pumpfun"
      ? "Live · bonding curve"
      : market.source === "jupiter"
        ? "Live · Jupiter"
        : "Awaiting verified price";

  return (
    <section className="relative overflow-hidden rounded-2xl border border-white/5 bg-[#08080a]">
      <Image
        src="/branding/image7-two.jpg"
        alt=""
        fill
        priority
        sizes="100vw"
        className="object-cover opacity-40"
      />
      <div
        className="absolute inset-0 bg-gradient-to-t from-[#08080a] via-[#08080a]/70 to-[#08080a]/30"
        aria-hidden
      />
      <div className="absolute inset-0 showcase-light" aria-hidden />
      <div
        className="gold-blob left-[6%] top-[14%] h-64 w-64 opacity-50"
        aria-hidden
      />
      <div
        className="gold-blob right-[8%] bottom-[16%] h-56 w-56 opacity-35 [animation-delay:-3s]"
        aria-hidden
      />

      <div className="relative px-5 pb-6 pt-12 md:px-8 md:pb-8 md:pt-16 lg:pt-20">
        <div className="max-w-3xl">
          <p className="text-[0.65rem] font-bold uppercase tracking-[0.35em] text-gold-strong">
            Solana · Fair Launch · Community-Owned
          </p>
          <h1 className="mt-4 text-4xl font-black leading-[1.05] tracking-tight text-white md:text-6xl gold-animated">
            GOLD IN THE DIGITAL AGE
          </h1>
          <p className="mt-5 max-w-xl text-sm leading-relaxed text-white/75 md:text-base">
            MuloCoin ($MULO) is a community-owned digital asset launched fair on
            Solana&apos;s bonding curve — no presale, no team allocation. Every
            number below is live and on-chain: price, curve progress, holders and
            trades.
          </p>
          <div className="mt-7 flex flex-wrap items-center gap-3">
            <Link href="/trade">
              <Button variant="gold" size="lg">
                Trade MULO
              </Button>
            </Link>
            <Link href="/analytics">
              <Button variant="ghost" size="lg">
                View Analytics
              </Button>
            </Link>
            <Link href="/#why-mulo">
              <Button variant="ghost" size="lg">
                Why MULO?
              </Button>
            </Link>
          </div>
        </div>

        <div className="mt-9 grid grid-cols-2 gap-3 lg:grid-cols-4">
          <StatCard
            compact
            accent
            label="Price (USD)"
            value={
              priceReady && market.priceUsd !== null ? (
                <FlashValue value={market.priceUsd}>
                  <AnimatedNumber
                    value={market.priceUsd}
                    format={(v) => `$${formatNumber(v, 6)}`}
                  />
                </FlashValue>
              ) : (
                "$--"
              )
            }
            sub={sourceLabel}
          />
          <StatCard
            compact
            label="Price (SOL)"
            value={
              <AnimatedNumber
                value={market.priceSol}
                format={(v) => formatSolShort(v)}
              />
            }
            sub={market.priceSol !== null ? "Live" : "Awaiting"}
          />
          <StatCard
            compact
            accent
            label="Curve Progress"
            value={
              <AnimatedNumber
                value={curve.progressPct}
                format={(v) => `${formatNumber(v, 1)}%`}
              />
            }
            sub="of 85 SOL graduation target"
          />
          <StatCard
            compact
            label="Holders"
            value={
              <AnimatedNumber
                value={holders.holderCount}
                format={(v) => formatCompact(v)}
              />
            }
            sub={holders.status === "ready" ? "On-chain" : "Awaiting"}
          />
        </div>
      </div>
    </section>
  );
}