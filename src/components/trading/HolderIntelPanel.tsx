"use client";

import { useGmgnHolders } from "@/hooks/useGmgnHolders";
import { GlassCard } from "@/components/ui/GlassCard";
import { DataState } from "@/components/ui/DataState";
import { Badge } from "@/components/ui/Badge";
import { EmptyState } from "@/components/ui/EmptyState";
import {
  formatCompact,
  formatNumber,
  formatRelativeTime,
  formatSolShort,
  shortenAddress,
  explorerAccountUrl,
} from "@/lib/formatting";
import type { GmgnHolder } from "@/services/gmgn/holders";
import { WALLET_CLASS_LABEL } from "@/services/gmgn/intel-types";
import type { GmgnWalletClass } from "@/services/gmgn/intel-types";
import { ExternalIcon, UsersIcon } from "@/components/ui/icons";

function classBadge(topClass: GmgnWalletClass, suspicious: boolean) {
  switch (topClass) {
    case "smart":
    case "kol":
      return (
        <Badge variant="gold" className="!text-[0.55rem]">
          {WALLET_CLASS_LABEL[topClass]}
        </Badge>
      );
    case "whale":
      return (
        <Badge variant="gray" className="!text-[0.55rem]">
          {WALLET_CLASS_LABEL[topClass]}
        </Badge>
      );
    case "sniper":
    case "rat":
    case "bundler":
      return (
        <Badge variant="red" className="!text-[0.55rem]">
          {WALLET_CLASS_LABEL[topClass]}
        </Badge>
      );
    case "creator":
      return (
        <Badge variant="amber" className="!text-[0.55rem]">
          {WALLET_CLASS_LABEL[topClass]}
        </Badge>
      );
    case "top":
      return suspicious ? (
        <Badge variant="red" className="!text-[0.55rem]">
          Flagged
        </Badge>
      ) : null;
    default:
      return null;
  }
}

function fundLabel(holder: GmgnHolder): string | null {
  if (!holder.fundFrom) return null;
  if (holder.fundFromAddress) {
    return `Funded from ${shortenAddress(holder.fundFromAddress)}`;
  }
  return `Funded from ${holder.fundFrom}`;
}

function HolderRow({
  holder,
  degenerate,
}: {
  holder: GmgnHolder;
  degenerate: boolean;
}) {
  const pnl =
    holder.realizedProfit != null || holder.unrealizedProfit != null
      ? (holder.realizedProfit ?? 0) + (holder.unrealizedProfit ?? 0)
      : null;
  const funding = fundLabel(holder);

  return (
    <li className="flex items-center gap-2.5 rounded-lg bg-white/[0.03] border border-white/5 px-3 py-2">
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-1.5 flex-wrap">
          {classBadge(holder.topClass, holder.isSuspicious)}
          <a
            href={explorerAccountUrl(holder.address)}
            target="_blank"
            rel="noopener noreferrer"
            className="font-mono text-[0.7rem] text-white/85 hover:text-gold transition-colors"
          >
            {holder.name || holder.twitter
              ? holder.name || `@${holder.twitter}`
              : shortenAddress(holder.address)}{" "}
            <ExternalIcon className="h-3 w-3 inline-block opacity-50" />
          </a>
        </div>
        <p className="text-[0.62rem] muted-text mt-0.5">
          {degenerate
            ? `${formatCompact(holder.balance)} MULO`
            : `${formatNumber(holder.supplyPct * 100, 2)}% of supply`}
          {holder.avgCost != null &&
            ` · cost ${formatSolShort(holder.avgCost)}`}
          {holder.startHoldingAt != null &&
            ` · since ${formatRelativeTime(holder.startHoldingAt)}`}
          {funding ? ` · ${funding}` : ""}
        </p>
      </div>
      <div className="text-right shrink-0">
        <p
          className={`text-xs font-semibold tabular-nums ${
            pnl !== null
              ? pnl >= 0
                ? "text-emerald-400"
                : "text-red-400"
              : "text-white/90"
          }`}
        >
          {pnl !== null
            ? `${pnl >= 0 ? "+" : ""}${formatSolShort(pnl)}`
            : holder.usdValue > 0
              ? formatCompact(holder.usdValue) + " USD"
              : "--"}
        </p>
        <p className="text-[0.62rem] muted-text tabular-nums">
          {formatCompact(Math.max(holder.buyVolumeUsd, holder.usdValue))} USD
        </p>
      </div>
    </li>
  );
}

function ShareChip({
  label,
  value,
  highlight = false,
}: {
  label: string;
  value: string;
  highlight?: boolean;
}) {
  return (
    <div
      className={`flex-1 rounded-lg border px-2 py-1.5 text-center ${
        highlight
          ? "border-gold/30 bg-gold/[0.07]"
          : "border-white/5 bg-white/[0.03]"
      }`}
    >
      <div
        className={`text-lg font-black tabular-nums ${
          highlight ? "text-gold" : "text-white"
        }`}
      >
        {value}
      </div>
      <div className="text-[0.58rem] uppercase tracking-widest muted-text">
        {label}
      </div>
    </div>
  );
}

function pct(value: number | null): string {
  if (value === null) return "--";
  return `${formatNumber(value * 100, value < 0.01 ? 2 : 1)}%`;
}

export function HolderIntelPanel() {
  const { data, reload } = useGmgnHolders();
  const snapshot = data.snapshot;

  const smartTotal =
    (snapshot?.summary.tags.smart ?? 0) +
    (snapshot?.summary.tags.renowned ?? 0) +
    (snapshot?.summary.tags.whale ?? 0);

  return (
    <GlassCard>
      <div className="flex items-center justify-between mb-3">
        <h3 className="text-sm font-bold uppercase tracking-widest">
          Who Holds MULO
        </h3>
        <div className="flex items-center gap-1.5">
          <Badge variant="gray" className="!text-[0.55rem]">
            {snapshot?.source === "chain" ? "On-chain" : "GMGN Radar"}
          </Badge>
          <UsersIcon className="h-4 w-4 muted-text" />
        </div>
      </div>

      <DataState
        status={data.status === "ready" ? "ready" : "unavailable"}
        loadingLines={4}
        loadingMessage="Reading holder accounts..."
        onRetry={reload}
        unavailableMessage="Holders radar unavailable right now."
      >
        {snapshot ? (
          <>
            <div className="flex gap-1.5 mb-3">
              <ShareChip
                label="Pool"
                value={pct(snapshot.summary.poolShare)}
                highlight={
                  snapshot.summary.poolShare !== null &&
                  snapshot.summary.poolShare > 0.9
                }
              />
              <ShareChip
                label="Creator"
                value={pct(snapshot.summary.devShare)}
                highlight={
                  snapshot.summary.devShare !== null &&
                  snapshot.summary.devShare > 0.01
                }
              />
              <ShareChip label="Top 10" value={pct(snapshot.summary.top10)} />
              <ShareChip
                label="Smart"
                value={String(smartTotal)}
                highlight={smartTotal > 0}
              />
            </div>

            {snapshot.summary.degenerateFloat && (
              <p className="text-[0.68rem] amber-text leading-relaxed rounded-lg bg-amber-500/10 border border-amber-500/25 px-3 py-2 mb-3">
                Nearly all supply sits in the bonding-curve pool, so share
                percentages are shown as absolute MULO balances instead.
              </p>
            )}

            <p className="text-[0.68rem] muted-text leading-relaxed mb-3">
              {smartTotal > 0 ? (
                <span className="text-gold font-semibold">
                  {smartTotal} smart-money wallet
                  {smartTotal !== 1 ? "s" : ""} hold MuloCoin.
                </span>
              ) : (
                <>
                  No flagged smart-money wallets hold MuloCoin yet — the
                  dominant holder is the bonding-curve pool.
                </>
              )}
            </p>

            {snapshot.holders.length === 0 ? (
              <EmptyState
                title="Only the pool"
                message="Wallet-level holder details appear as accounts grow."
              />
            ) : (
              <ul className="space-y-1.5 max-h-[360px] overflow-y-auto pr-1">
                {snapshot.holders.slice(0, 10).map((holder) => (
                  <HolderRow
                    key={holder.address}
                    holder={holder}
                    degenerate={snapshot.summary.degenerateFloat}
                  />
                ))}
              </ul>
            )}
          </>
        ) : null}
      </DataState>
    </GlassCard>
  );
}