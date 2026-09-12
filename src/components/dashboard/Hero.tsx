"use client";

import Link from "next/link";
import { TokenLogo } from "@/components/ui/TokenLogo";
import { Button } from "@/components/ui/Button";
import { StatCard } from "@/components/ui/StatCard";
import { useMarketData } from "@/hooks/useMarketData";
import { useHolders } from "@/hooks/useHolders";
import {
  formatNumber,
  formatPercent,
  formatUsd,
  formatCompact,
} from "@/lib/formatting";

export function Hero() {
  const { data: market } = useMarketData();
  const { data: holders } = useHolders();
  const priceReady = market.status === "ready" && market.priceUsd !== null;
  const change = market.change24hPct;

  const priceSub = priceReady ? (
    <span className={change !== null && change >= 0 ? "text-emerald-400" : "text-red-400"}>
      {change !== null ? formatPercent(change) : "--"} 24h
    </span>
  ) : market.status === "unavailable" ? (
    "Awaiting verified market price"
  ) : (
    "No verified market source"
  );

  const mcapSub =
    market.marketCapUsd !== null
      ? "Market Cap"
      : market.circulatingSupply === null
        ? "Awaiting supply data"
        : undefined;

  return (
    <section className="relative overflow-hidden rounded-2xl border border-white/5 bg-gradient-to-b from-[#101014] to-transparent p-5 md:p-6">
      <div className="showcase-light absolute inset-0" aria-hidden />
      <div className="relative flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div className="flex flex-col md:flex-row md:items-center gap-4">
          <div className="flex items-center gap-4">
            <TokenLogo size={52} />
            <div>
              <h1 className="text-2xl md:text-3xl font-black gold-gradient-text leading-none">
                MULOCOIN
              </h1>
              <p className="gold-text font-semibold mt-0.5">$MULO</p>
            </div>
          </div>
          <p className="text-sm muted-text max-w-xl leading-relaxed">
            Community-driven digital asset on Solana Mainnet Beta. Live on-chain
            data, bonding curve tracking, trading and analytics.
          </p>
        </div>

        <div className="flex flex-wrap gap-3 shrink-0">
          <Link href="/trade">
            <Button variant="gold">Trade MULO</Button>
          </Link>
          <Link href="/analytics">
            <Button variant="ghost">View Analytics</Button>
          </Link>
        </div>
      </div>

      <div className="relative mt-5 grid grid-cols-2 lg:grid-cols-4 gap-3">
        <StatCard
          compact
          label="Price"
          value={priceReady ? `$${formatNumber(market.priceUsd ?? 0, 6)}` : "$--"}
          sub={priceSub}
          accent
        />
        <StatCard
          compact
          label="Market Cap"
          value={
            market.marketCapUsd !== null
              ? formatUsd(market.marketCapUsd, { compact: true })
              : "--"
          }
          sub={mcapSub}
        />
        <StatCard
          compact
          label="Holders"
          value={
            holders.holderCount !== null
              ? formatCompact(holders.holderCount)
              : "--"
          }
          sub={holders.status === "ready" ? "Largest accounts on-chain" : "Awaiting on-chain data"}
        />
        <StatCard
          compact
          label="24h Volume"
          value={
            market.volume24hUsd !== null
              ? formatUsd(market.volume24hUsd, { compact: true })
              : "--"
          }
          sub={
            market.source === "jupiter"
              ? "Jupiter"
              : market.source === "pumpfun"
                ? "Bonding curve"
                : market.source === "demo"
                  ? "Live feed"
                  : "Unavailable"
          }
        />
      </div>
    </section>
  );
}