"use client";

import { useHolders } from "@/hooks/useHolders";
import { useRecentTrades } from "@/hooks/useRecentTrades";
import { WHALE_THRESHOLD_MULO } from "@/lib/constants";
import { formatCompact, formatNumber } from "@/lib/formatting";
import { PageHeader } from "@/components/ui/PageHeader";
import { StatCard } from "@/components/ui/StatCard";
import { GlassCard } from "@/components/ui/GlassCard";
import { Badge } from "@/components/ui/Badge";
import { ProgressBar } from "@/components/ui/ProgressBar";
import { HoldersWidget } from "@/components/dashboard/HoldersWidget";
import { WhaleAlertsWidget } from "@/components/dashboard/WhaleAlertsWidget";
import { RecentTradesWidget } from "@/components/dashboard/RecentTradesWidget";

export function AnalyticsPageClient() {
  const { data: holdersData } = useHolders();
  const { data: tradesData } = useRecentTrades();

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
        right={
          <Badge variant="green" pulse>
            Live
          </Badge>
        }
      />

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <StatCard
          label="Holder Count"
          value={
            holdersData.status === "ready" && holdersData.holderCount !== null
              ? holdersData.holderCount.toLocaleString()
              : "--"
          }
          sub={
            holdersData.status === "ready"
              ? undefined
              : "Awaiting indexer"
          }
        />
        <StatCard
          label="Largest Concentration"
          value={top5Pct !== null ? `${formatNumber(top5Pct, 2)}%` : "--"}
          sub="Top 5 accounts"
          accent
        />
        <StatCard
          label="Whale Threshold"
          value={`${formatCompact(WHALE_THRESHOLD_MULO)} MULO`}
          sub="Configurable threshold"
        />
        <StatCard
          label="Trade Feed"
          value={
            tradesData.status === "ready" && tradesData.available
              ? `${tradesData.trades.length} txs`
              : "Unavailable"
          }
          sub="Verified"
        />
      </div>

      <div className="grid lg:grid-cols-3 gap-5">
        <div className="lg:col-span-2">
          <HoldersWidget />
        </div>
        <div className="lg:col-span-1">
          <WhaleAlertsWidget />
        </div>
      </div>

      <GlassCard>
        <h3 className="text-sm font-bold uppercase tracking-widest mb-4">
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
              Based on the largest on-chain accounts. Full holder distribution requires an
              indexer.
            </p>
          </div>
        ) : (
          <div className="py-4 text-center">
            <p className="muted-text text-sm">Awaiting on-chain data</p>
          </div>
        )}
      </GlassCard>

      <RecentTradesWidget />
    </div>
  );
}
