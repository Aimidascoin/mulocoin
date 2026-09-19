import type { Metadata } from "next";
import { TradePageClient } from "@/components/trading/TradePageClient";
import { PumpfunStats } from "@/components/dashboard/PumpfunStats";
import { VerifiedStatusStrip } from "@/components/site/VerifiedStatusStrip";

export const metadata: Metadata = {
  title: "Trade MULO",
  description:
    "MuloCoin trading terminal with candlestick chart, buy/sell panel and slippage controls.",
};

export const dynamic = "force-dynamic";

export default function TradePage() {
  return (
    <div className="space-y-4">
      <VerifiedStatusStrip />
      <TradePageClient />
      <PumpfunStats />
    </div>
  );
}