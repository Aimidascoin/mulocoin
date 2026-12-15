"use client";

import { useState } from "react";
import { GlassCard } from "@/components/ui/GlassCard";
import { usePumpfunStats, type PumpfunStatsData } from "@/hooks/usePumpfunStats";
import {
  formatNumber,
  formatUsd,
  formatSol,
  formatPercent,
  shortenAddress,
  explorerAccountUrl,
} from "@/lib/formatting";

type WindowKey = "m5" | "h1" | "h24";

const WINDOW_LABEL: Record<WindowKey, string> = {
  m5: "5m",
  h1: "1h",
  h24: "24h",
};

function Row({
  label,
  labelClass = "muted-text",
  value,
  valueClass = "text-white",
  sub,
}: {
  label: string;
  labelClass?: string;
  value: string;
  valueClass?: string;
  sub?: string;
}) {
  return (
    <li className="flex items-center justify-between gap-2 rounded-lg border border-white/5 bg-white/5 px-3 py-2">
      <span className={labelClass}>{label}</span>
      <span className="text-right">
        <span className={`font-semibold tabular-nums ${valueClass}`}>
          {value}
        </span>
        {sub && <span className="block text-[0.62rem] muted-text">{sub}</span>}
      </span>
    </li>
  );
}

export function PumpfunStats({
  initial,
}: {
  initial?: PumpfunStatsData | null;
}) {
  const { data } = usePumpfunStats(45_000, initial);
  const [window, setWindow] = useState<WindowKey>("m5");

  const stats = data.stats;
  const audit = data.audit;
  const pool = data.pool;

  const changePct = stats?.priceChangePct[window] ?? null;
  const changePositive = changePct !== null && changePct >= 0;

  const volumeUsd = stats?.volumeUsd ?? null;
  const buyVolUsd = stats?.buyVolumeUsd ?? null;
  const sellVolUsd = stats?.sellVolumeUsd ?? null;

  return (
    <section className="grid grid-cols-1 lg:grid-cols-3 gap-3">
      <GlassCard>
        <div className="flex items-center justify-between mb-3">
          <h3 className="text-sm font-bold uppercase tracking-widest">Stats</h3>
          <span className="text-[0.65rem] muted-text">On-chain</span>
        </div>

        <div className="flex gap-1.5 mb-2.5">
          {(Object.keys(WINDOW_LABEL) as WindowKey[]).map((key) => (
            <button
              key={key}
              onClick={() => setWindow(key)}
              className={`rounded-md px-2.5 py-1 text-xs font-semibold transition-colors ${
                window === key
                  ? "bg-gold/15 text-gold border border-gold/30"
                  : "bg-white/[0.04] border border-white/10 muted-text hover:text-white"
              }`}
            >
              {WINDOW_LABEL[key]}
            </button>
          ))}
        </div>

        <div className="mb-3">
          <div className="text-[0.62rem] uppercase tracking-wider muted-text">
            Price change
          </div>
          <div
            className={`text-xl font-black tabular-nums ${
              changePct === null
                ? "muted-text"
                : changePositive
                  ? "text-emerald-400"
                  : "text-red-400"
            }`}
          >
            {changePct === null ? "Live check" : formatPercent(changePct)}
          </div>
        </div>

        <div className="rounded-lg bg-white/[0.03] border border-white/5 px-3 py-2 mb-2.5">
          <div className="text-[0.62rem] uppercase tracking-wider muted-text">
            Volume
          </div>
          <div className="flex items-baseline gap-2">
            <span className="text-xl font-bold tabular-nums text-white">
              {volumeUsd !== null && volumeUsd > 0
                ? formatUsd(volumeUsd, { compact: true })
                : stats && stats.volumeSol > 0
                  ? formatSol(stats.volumeSol, { compact: true })
                  : "Live check"}
            </span>
            {volumeUsd !== null && volumeUsd > 0 && stats && (
              <span className="text-[0.65rem] muted-text">
                ≈ {formatSol(stats.volumeSol, { compact: true })}
              </span>
            )}
          </div>
        </div>

        <ul className="space-y-1">
          <Row
            label="Buys"
            labelClass="text-emerald-400"
            value={
              stats ? `${stats.buys} · ${buyVolUsd ? formatUsd(buyVolUsd, { compact: true }) : formatSol(stats.buyVolumeSol, { compact: true })}` : "Live check"
            }
            valueClass="text-emerald-400"
          />
          <Row
            label="Sells"
            labelClass="text-red-400"
            value={
              stats ? `${stats.sells} · ${sellVolUsd ? formatUsd(sellVolUsd, { compact: true }) : formatSol(stats.sellVolumeSol, { compact: true })}` : "Live check"
            }
            valueClass="text-red-400"
          />
          <Row
            label="Buyers"
            labelClass="text-emerald-400"
            value={stats ? String(stats.buyers) : "Live check"}
            sub={stats ? "unique wallets" : undefined}
          />
          <Row
            label="Sellers"
            labelClass="text-red-400"
            value={stats ? String(stats.sellers) : "Live check"}
            sub={stats ? "unique wallets" : undefined}
          />
        </ul>
      </GlassCard>

      <GlassCard>
        <div className="flex items-center justify-between mb-3">
          <h3 className="text-sm font-bold uppercase tracking-widest">Audit</h3>
          <span className="text-[0.65rem] muted-text">On-chain</span>
        </div>

        <ul className="space-y-1">
          <Row
            label="Holders"
            value={audit?.holders != null ? String(audit.holders) : "Live check"}
            sub={
              audit?.externalHolders != null
                ? `${audit.externalHolders} non-vault`
                : undefined
            }
          />
          <Row
            label="Top 10"
            value={
              audit?.top10Pct != null
                ? formatNumber(audit.top10Pct, 2) + "%"
                : "Live check"
            }
          />
          <Row
            label="Dev"
            value={
              audit?.devPct != null ? formatNumber(audit.devPct, 2) + "%" : "Live check"
            }
            sub={audit?.devPct != null ? `creator ${shortenAddress("7GtSarEHjTJ6RC7L2bYfkNr5SXMBy98Kp7fr971apEPG")}` : undefined}
          />
          <Row label="Snipers" value={audit?.snipers != null ? formatNumber(audit.snipers, 1) + "%" : "Live check"} />
          <Row label="Bundlers" value={audit?.bundlers != null ? formatNumber(audit.bundlers, 1) + "%" : "Live check"} />
          <Row
            label="Total fees"
            value={
              audit?.totalFeesSol != null
                ? data.solUsd !== null
                  ? `≈ ${formatUsd(audit.totalFeesSol * data.solUsd, { compact: true })} · ${formatSol(audit.totalFeesSol, { compact: true })}`
                  : formatSol(audit.totalFeesSol)
                : "Live check"
            }
            sub={
              audit?.totalFeesSol != null
                ? "fee account · " + shortenAddress(audit.treasury ?? "Gcf4jEvx48ktNfqZ6xP969451exQwK66UY7f6ymBNN5n")
                : undefined
            }
          />
        </ul>
        <p className="mt-2.5 text-[0.62rem] muted-text">
          Holder count includes the protocol launch reserve; concentration,
          dev share and volume metrics exclude vault accounts (bonding curve +
          launch reserve). Sniper / bundler heuristics require a full
          transaction indexer and are not yet configured.
        </p>
      </GlassCard>

      <GlassCard>
        <div className="flex items-center justify-between mb-3">
          <h3 className="text-sm font-bold uppercase tracking-widest">
            Pool information
          </h3>
          <span className="text-[0.65rem] muted-text">Bonding curve</span>
        </div>

        <ul className="space-y-1">
          <li className="flex items-center justify-between gap-2 rounded-lg bg-white/[0.03] border border-white/5 px-3 py-1.5">
            <span className="muted-text">Paired with</span>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-sky-500/10 border border-sky-400/30 px-2.5 py-0.5 text-xs font-bold text-sky-300">
              <span className="h-2 w-2 rounded-full bg-sky-400 animate-pulse" />
              SOL
            </span>
          </li>
          <Row
            label="Total liquidity"
            value={
              pool?.liquidityUsd != null && pool.liquidityUsd > 0
                ? `${formatUsd(pool.liquidityUsd, { compact: true })} · ${formatSol(pool.liquiditySol ?? 0, { compact: true })}`
                : pool?.liquiditySol != null && pool.liquiditySol > 0
                  ? formatSol(pool.liquiditySol, { compact: true })
                  : "Live check"
            }
            valueClass="text-gold"
          />
          <Row
            label="Market cap"
            value={
              pool?.marketCapUsd != null && pool.marketCapUsd > 0
                ? formatUsd(pool.marketCapUsd, { compact: true })
                : pool?.priceSol != null && pool.priceSol > 0
                  ? formatSol(pool.priceSol, { compact: true }) + "/MULO"
                  : "Live check"
            }
          />
          <Row
            label="Graduation"
            value={
              pool?.graduationPct != null
                ? formatNumber(pool.graduationPct, 1) + "%"
                : "Live check"
            }
            sub="of 85 SOL target"
          />
        </ul>

        {pool?.graduationPct != null && (
          <div className="mt-2.5 h-2 rounded-full bg-white/[0.06] overflow-hidden">
            <div
              className="h-full rounded-full bg-gradient-to-r from-gold/70 to-gold"
              style={{ width: `${Math.min(100, pool.graduationPct)}%` }}
            />
          </div>
        )}

        <a
          href={explorerAccountUrl("Gcf4jEvx48ktNfqZ6xP969451exQwK66UY7f6ymBNN5n")}
          target="_blank"
          rel="noopener noreferrer"
          className="mt-2.5 inline-block text-[0.65rem] text-gold/80 hover:text-gold"
        >
          View treasury →
        </a>
      </GlassCard>
    </section>
  );
}