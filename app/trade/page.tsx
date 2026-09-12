import type { Metadata } from "next";
import { TradePageClient } from "@/components/trading/TradePageClient";
import { PumpfunStats } from "@/components/dashboard/PumpfunStats";

export const metadata: Metadata = {
  title: "Trade MULO",
  description:
    "MuloCoin trading terminal with candlestick chart, buy/sell panel and slippage controls.",
};

export default function TradePage() {
  return (
    <>
      <TradePageClient />
      <PumpfunStats />
    </>
  );
}