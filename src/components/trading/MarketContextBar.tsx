"use client";

import { usePumpfunStats } from "@/hooks/usePumpfunStats";
import { GlassCard } from "@/components/ui/GlassCard";
import {
  formatUsd,
  formatSol,
  formatPercent,
} from "@/lib/formatting";

function Stat({
  label,
  value,
  valueClass = "",
}: {
  label: string;
  value: string;
  valueClass?: string;
}) {
  return (
    <div className="stat-chip">
      <span className="stat-label">{label}</span>
      <span className={`stat-value ${valueClass}`}>{value}</span>
    </div>
  );
}

export function MarketContextBar() {
  const { data } = usePumpfunStats();
  const { pool, stats, audit } = data;

  if (data.status === "unavailable") return null;

  const mcap =
    pool?.marketCapUsd != null && pool.marketCapUsd > 0
      ? formatUsd(pool.marketCapUsd, { compact: true })
      : pool?.priceSol != null && pool.priceSol > 0
        ? formatSol(pool.priceSol, { compact: true }) + "/MULO"
        : "—";

  const liq =
    pool?.liquiditySol != null && pool.liquiditySol > 0
      ? formatSol(pool.liquiditySol, { compact: true })
      : "—";

  const grad =
    pool?.graduationPct != null ? formatPercent(pool.graduationPct) : "—";

  const vol =
    stats?.volumeSol != null && stats.volumeSol > 0
      ? formatSol(stats.volumeSol, { compact: true })
      : "—";

  const holders =
    audit?.externalHolders != null ? String(audit.externalHolders) : "—";

  const buysSells =
    stats ? `${stats.buys}/${stats.sells}` : "—";

  const change24h = stats?.priceChangePct.h24;

  return (
    <GlassCard className="px-4 py-3">
      <div className="flex items-center gap-1 overflow-x-auto">
        <Stat label="Market Cap" value={mcap} />
        <Stat label="Liquidity" value={`${liq} SOL`} valueClass="text-gold" />
        <Stat label="Holders" value={holders} />
        <Stat label="Graduation" value={grad} />
        <Stat label="Volume 24h" value={`${vol} SOL`} />
        <Stat label="Buys/Sells" value={buysSells} />
        {change24h != null && (
          <Stat
            label="24h"
            value={formatPercent(change24h)}
            valueClass={change24h >= 0 ? "text-emerald-400" : "text-red-400"}
          />
        )}
      </div>
    </GlassCard>
  );
}
