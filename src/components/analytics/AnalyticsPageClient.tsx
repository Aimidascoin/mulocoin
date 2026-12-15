"use client";

import { useHolders } from "@/hooks/useHolders";
import { useRecentTrades } from "@/hooks/useRecentTrades";
import { useBondingCurve } from "@/hooks/useBondingCurve";
import { useMarketData } from "@/hooks/useMarketData";
import { formatNumber, formatUsd } from "@/lib/formatting";
import { PageHeader } from "@/components/ui/PageHeader";
import { StatCard } from "@/components/ui/StatCard";
import { ProgressBar } from "@/components/ui/ProgressBar";
import { HoldersWidget } from "@/components/dashboard/HoldersWidget";
import { WhaleAlertsWidget } from "@/components/dashboard/WhaleAlertsWidget";
import { RecentTradesWidget } from "@/components/dashboard/RecentTradesWidget";
import { BondingCurveCard } from "@/components/dashboard/BondingCurveCard";
import { LiveSupplyPanel } from "@/components/dashboard/LiveSupplyPanel";
import type { SupplyData } from "@/hooks/useSupply";
import type { HoldersResult } from "@/hooks/useHolders";
import type { TradesResult } from "@/hooks/useRecentTrades";
import { MULOCOIN } from "@/lib/mulocoin";

export function AnalyticsPageClient({
  initialSupply,
  initialAnalytics,
  initialHolders,
  initialTrades,
}: {
  initialSupply?: SupplyData | null;
  initialHolders?: HoldersResult | null;
  initialTrades?: TradesResult | null;
  /** Server snapshot seeds for stat cards whose hooks share its sources. */
  initialAnalytics?: {
    priceUsd: number | null;
    curvePct: number | null;
    curveSol: number | null;
  };
}) {
  const { data: holdersData } = useHolders();
  const { data: tradesData } = useRecentTrades();
  const { data: curveData } = useBondingCurve();

  const { data: marketData } = useMarketData();

  const top5Pct =
    holdersData.status === "ready"
      ? holdersData.holders.slice(0, 5).reduce((sum, h) => sum + h.supplyPct, 0)
      : null;

  const top10Pct =
    holdersData.status === "ready"
      ? holdersData.holders.slice(0, 10).reduce((sum, h) => sum + h.supplyPct, 0)
      : null;

  return (
    <div className="space-y-6">
      <PageHeader
        image={{
          src: "/branding/mulocoin-art-2.jpg",
          alt: "MuloCoin art",
          width: 330,
          height: 328,
        }}
        title="On-Chain Analytics"
        subtitle="Live market snapshot, holder distribution and on-chain activity for MuloCoin."
      />

      {/* ── Top stat cards ── */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <StatCard
          label="Price"
          value={
            marketData.status === "ready" && marketData.priceUsd !== null
              ? formatUsd(marketData.priceUsd)
              : initialAnalytics?.priceUsd != null
                ? formatUsd(initialAnalytics.priceUsd)
                : "--"
          }
          sub={
            marketData.status === "ready" && marketData.change24hPct !== null
              ? `${marketData.change24hPct >= 0 ? "+" : ""}${formatNumber(marketData.change24hPct, 1)}% 24h`
              : initialAnalytics?.priceUsd != null
                ? "Live snapshot"
                : "Awaiting price data"
          }
        />
        <StatCard
          label="Market Cap"
          value={
            marketData.status === "ready" && marketData.marketCapUsd !== null
              ? formatUsd(marketData.marketCapUsd, { compact: true })
              : initialAnalytics?.priceUsd != null
                ? formatUsd(initialAnalytics.priceUsd * MULOCOIN.totalSupply, {
                    compact: true,
                  })
                : "--"
          }
          sub="Fully diluted"
          accent
        />
        <StatCard
          label="Bonding Curve"
          value={
            curveData.progressPct !== null
              ? `${formatNumber(curveData.progressPct, 1)}%`
              : initialAnalytics?.curvePct != null
                ? `${formatNumber(initialAnalytics.curvePct, 1)}%`
                : "--"
          }
          sub={
            curveData.currentSol !== null
              ? `${formatNumber(curveData.currentSol, 2)} / ${formatNumber(curveData.targetSol, 2)} SOL`
              : initialAnalytics?.curveSol != null
                ? `${formatNumber(initialAnalytics.curveSol, 2)} / ${formatNumber(curveData.targetSol, 2)} SOL`
                : "Loading curve…"
          }
        />
        <StatCard
          label="Trades"
          value={
            tradesData.status === "ready" && tradesData.trades.length > 0
              ? `${tradesData.trades.length} txs`
              : tradesData.status === "ready"
                ? "0 txs"
                : tradesData.status === "loading"
                  ? "Loading…"
                  : "Unavailable"
          }
          sub="On-chain verified"
        />
      </div>

      {/* ── Supply overview ── */}
      <LiveSupplyPanel initialData={initialSupply} />

      {/* ── Bonding curve ── */}
      <div className="grid lg:grid-cols-2 gap-3">
        <BondingCurveCard />
        <div className="glass-card p-6">
          <h3 className="text-sm font-bold uppercase tracking-widest mb-3">
            Holder Concentration
          </h3>
          {holdersData.status === "ready" && top10Pct !== null ? (
            <div>
              <div className="flex items-baseline justify-between mb-2">
                <span className="text-2xl font-bold tabular-nums gold-text">
                  {formatNumber(top10Pct, 2)}%
                </span>
                <span className="text-xs muted-text">Top 10 accounts</span>
              </div>
              <ProgressBar value={top10Pct} />
              <p className="mt-3 text-[0.68rem] muted-text">
                {top5Pct !== null && (
                  <>
                    Top 5 hold{" "}
                    <span className="gold-text font-semibold">
                      {formatNumber(top5Pct, 2)}%
                    </span>
                    .
                  </>
                )}{" "}
                Full holder distribution requires an indexer.
              </p>
            </div>
          ) : (
            <div className="py-4 text-center">
              <p className="muted-text text-sm">Awaiting on-chain data</p>
            </div>
          )}
        </div>
      </div>

      {/* ── Holders + whale alerts ── */}
      <div className="grid lg:grid-cols-3 gap-5">
        <div className="lg:col-span-2">
          <HoldersWidget initial={initialHolders} />
        </div>
        <div className="lg:col-span-1">
          <WhaleAlertsWidget />
        </div>
      </div>

      {/* ── Recent trades ── */}
      <RecentTradesWidget initial={initialTrades} />
    </div>
  );
}
