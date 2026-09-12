"use client";

import Image from "next/image";
import { useMarketData } from "@/hooks/useMarketData";
import { formatNumber, formatPercent } from "@/lib/formatting";
import { Badge } from "@/components/ui/Badge";

export function TradeHeader() {
  const { data: market } = useMarketData();
  const priceReady = market.status === "ready" && market.priceUsd !== null;

  return (
    <div className="flex items-center justify-between gap-4 flex-wrap">
      <div className="flex items-center gap-5">
        <Image
          src="/branding/mulocoin-art-3.jpg"
          alt="MuloCoin art"
          width={335}
          height={339}
          className="block h-32 w-32 shrink-0 rounded-2xl border border-gold/30 object-contain"
        />
        <div>
          <p className="muted-text text-[0.65rem] uppercase tracking-widest mb-1">
            MULO / SOL
          </p>
          <div className="flex items-center gap-3">
            <p className="text-3xl md:text-4xl font-black tabular-nums gold-text">
              {priceReady ? `$${formatNumber(market.priceUsd ?? 0, 6)}` : "$--"}
            </p>
            {priceReady && market.change24hPct !== null && (
              <p
                className={`text-sm font-semibold tabular-nums ${
                  market.change24hPct >= 0 ? "text-emerald-400" : "text-red-400"
                }`}
              >
                {formatPercent(market.change24hPct)} 24h
              </p>
            )}
          </div>
          {!priceReady && market.status !== "loading" && (
            <p className="mt-1 text-xs muted-text">Awaiting verified market price</p>
          )}
        </div>
      </div>
      <Badge variant={market.source === "jupiter" || market.source === "pumpfun" ? "green" : market.source === "demo" ? "amber" : "gray"}>
        {market.source === "jupiter"
          ? "Jupiter Price Live"
          : market.source === "pumpfun"
            ? "Live Bonding Curve"
            : market.source === "demo"
              ? "Market Data"
              : "Awaiting Market Data"}
      </Badge>
    </div>
  );
}