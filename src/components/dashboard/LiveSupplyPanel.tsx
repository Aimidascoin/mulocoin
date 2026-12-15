"use client";

import { useSupply, type SupplyData } from "@/hooks/useSupply";
import { DataState } from "@/components/ui/DataState";
import { AnimatedNumber } from "@/components/ui/AnimatedNumber";
import { formatCompact, formatNumber } from "@/lib/formatting";
import { MULOCOIN } from "@/lib/mulocoin";

export function LiveSupplyPanel({
  initialData,
}: {
  initialData?: SupplyData | null;
}) {
  const { data, status, reload } = useSupply(60_000, initialData);

  const circulatingPct =
    data && data.totalSupply > 0
      ? (data.circulatingSupply / data.totalSupply) * 100
      : null;
  const lockedPct =
    data && data.totalSupply > 0
      ? (data.lockedInCurve / data.totalSupply) * 100
      : null;

  return (
    <div className="glass-card p-6 md:p-8">
      <div className="flex items-center justify-between mb-5 gap-3">
        <div className="flex items-center gap-2.5">
          <span className="relative flex h-2 w-2">
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-60" />
            <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-400" />
          </span>
          <h3 className="text-sm font-bold uppercase tracking-widest">
            Live Supply
          </h3>
        </div>
        <a
          href={`https://solscan.io/token/${MULOCOIN.mint}`}
          target="_blank"
          rel="noopener noreferrer"
          className="text-[0.65rem] muted-text hover:text-gold-strong transition-colors"
        >
          Verify on Solscan ↗
        </a>
      </div>

      <DataState
        status={status}
        loadingLines={3}
        loadingMessage="Reading supply from the Solana blockchain..."
        onRetry={reload}
        unavailableMessage="Live supply data unavailable — awaiting on-chain data"
      >
        {data && (
          <>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <p className="text-[0.65rem] font-semibold uppercase tracking-widest muted-text">
                  Total Supply
                </p>
                <p className="mt-1 text-2xl font-black gold-text">
                  <AnimatedNumber
                    value={data.totalSupply}
                    format={(v) => formatCompact(v)}
                  />
                </p>
                <p className="text-[0.68rem] muted-text mt-0.5">
                  Fixed — no mint authority
                </p>
              </div>
              <div>
                <p className="text-[0.65rem] font-semibold uppercase tracking-widest muted-text">
                  In Circulation
                </p>
                <p className="mt-1 text-2xl font-black text-foreground">
                  <AnimatedNumber
                    value={data.circulatingSupply}
                    format={(v) => formatCompact(v)}
                  />
                </p>
                <p className="text-[0.68rem] muted-text mt-0.5">
                  {circulatingPct !== null
                    ? `${formatNumber(circulatingPct, 2)}% of supply`
                    : "--"}
                </p>
              </div>
              <div>
                <p className="text-[0.65rem] font-semibold uppercase tracking-widest muted-text">
                  Curve-Locked
                </p>
                <p className="mt-1 text-2xl font-black text-sky-300">
                  <AnimatedNumber
                    value={data.lockedInCurve}
                    format={(v) => formatCompact(v)}
                  />
                </p>
                <p className="text-[0.68rem] muted-text mt-0.5">
                  {lockedPct !== null
                    ? `${formatNumber(lockedPct, 2)}% of supply`
                    : "--"}
                </p>
              </div>
            </div>

            <div className="mt-6">
              <div className="flex items-center justify-between text-[0.68rem] muted-text mb-1.5">
                <span>Circulating</span>
                <span className="tabular-nums">
                  {circulatingPct !== null
                    ? `${formatNumber(circulatingPct, 2)}%`
                    : "--"}
                </span>
              </div>
              <div className="h-2.5 rounded-full overflow-hidden flex border border-white/10 bg-white/5">
                <div
                  className="bg-gold h-full transition-all duration-700"
                  style={{ width: `${circulatingPct ?? 0}%` }}
                />
                <div
                  className="bg-sky-400/70 h-full transition-all duration-700"
                  style={{ width: `${lockedPct ?? 0}%` }}
                />
              </div>
              <p className="mt-2 text-[0.68rem] muted-text leading-relaxed">
                Bonding-curve tokens enter circulation as buyers purchase MULO
                with SOL. {formatNumber(data.burned, 0)} MULO burned to date.
              </p>
            </div>
          </>
        )}
      </DataState>
    </div>
  );
}
