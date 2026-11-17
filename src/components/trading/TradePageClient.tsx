"use client";

import dynamic from "next/dynamic";
import { TradePanel } from "@/components/trading/TradePanel";
import { RecentTradesWidget } from "@/components/dashboard/RecentTradesWidget";
import { TrustReceiptCard } from "@/components/dashboard/TrustReceiptCard";
import { GraduationAlertCard } from "@/components/dashboard/GraduationAlertCard";
import { ChartAuditCard } from "@/components/dashboard/ChartAuditCard";
import { TradeHeader } from "@/components/trading/TradeHeader";
import { MarketContextBar } from "@/components/trading/MarketContextBar";
import { GmgnIntelPanel } from "@/components/trading/GmgnIntelPanel";
import { HolderIntelPanel } from "@/components/trading/HolderIntelPanel";
import { HowToBuyGuide } from "@/components/trading/HowToBuyGuide";
import { GlassCard } from "@/components/ui/GlassCard";
import { Skeleton } from "@/components/ui/Skeleton";

const CandleChartCard = dynamic(
  () =>
    import("@/components/trading/CandleChartCard").then(
      (m) => m.CandleChartCard
    ),
  {
    ssr: false,
    loading: () => (
      <GlassCard>
        <div className="mb-4">
          <Skeleton className="w-32 h-6" />
        </div>
        <Skeleton className="h-[380px] w-full" />
      </GlassCard>
    ),
  }
);

export function TradePageClient() {
  return (
    <div className="space-y-4">
      <TradeHeader />

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 items-stretch">
        <div className="lg:col-span-2 space-y-4">
          <CandleChartCard />
          <MarketContextBar />
          <GmgnIntelPanel />
          <HolderIntelPanel />
          <RecentTradesWidget />
        </div>
        <div className="lg:col-span-1 space-y-4">
          <ChartAuditCard />
          <TrustReceiptCard />
          <TradePanel />
          <GraduationAlertCard />
        </div>
      </div>

      <HowToBuyGuide />
    </div>
  );
}