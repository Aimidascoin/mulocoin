"use client";

import { useGmgnIntel } from "@/hooks/useGmgnIntel";
import { GlassCard } from "@/components/ui/GlassCard";
import { DataState } from "@/components/ui/DataState";
import { Badge } from "@/components/ui/Badge";
import { EmptyState } from "@/components/ui/EmptyState";
import {
  formatCompact,
  formatRelativeTime,
  shortenAddress,
  explorerAccountUrl,
} from "@/lib/formatting";
import type { GmgnIntel, GmgnTrader } from "@/services/gmgn/intel-types";
import { WALLET_CLASS_LABEL } from "@/services/gmgn/intel-types";
import { ExternalIcon, UsersIcon } from "@/components/ui/icons";

function classBadge(trader: GmgnTrader) {
  switch (trader.topClass) {
    case "smart":
    case "kol":
      return <Badge variant="gold">{WALLET_CLASS_LABEL[trader.topClass]}</Badge>;
    case "whale":
      return (
        <Badge variant="gray">{WALLET_CLASS_LABEL[trader.topClass]}</Badge>
      );
    case "sniper":
    case "rat":
    case "bundler":
      return (
        <Badge variant="red">{WALLET_CLASS_LABEL[trader.topClass]}</Badge>
      );
    case "creator":
      return (
        <Badge variant="amber">{WALLET_CLASS_LABEL[trader.topClass]}</Badge>
      );
    default:
      return null;
  }
}

function TraderRow({ trader }: { trader: GmgnTrader }) {
  const pnl =
    trader.realizedProfit != null || trader.unrealizedProfit != null
      ? (trader.realizedProfit ?? 0) + (trader.unrealizedProfit ?? 0)
      : null;
  const active = trader.isOnCurve
    ? "Holding"
    : trader.buyTxCount > 0 && trader.sellTxCount === 0
      ? "Bought"
      : trader.sellTxCount > 0 && trader.buyTxCount === 0
        ? "Sold out"
        : "Traded";

  return (
    <li className="flex items-center gap-2.5 rounded-lg bg-white/[0.03] border border-white/5 px-3 py-2">
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-1.5 flex-wrap">
          {classBadge(trader)}
          {trader.isSuspicious && (
            <Badge variant="red" className="!text-[0.55rem]">
              Flagged
            </Badge>
          )}
          <a
            href={explorerAccountUrl(trader.address)}
            target="_blank"
            rel="noopener noreferrer"
            className="font-mono text-[0.7rem] text-white/85 hover:text-gold transition-colors"
          >
            {trader.name || trader.twitter
              ? trader.name || `@${trader.twitter}`
              : shortenAddress(trader.address)}{" "}
            <ExternalIcon className="h-3 w-3 inline-block opacity-50" />
          </a>
        </div>
        <p className="text-[0.62rem] muted-text mt-0.5">
          {active} · {formatCompact(trader.balanceUsd)} USD ·{" "}
          {formatRelativeTime(trader.lastActive)}
        </p>
      </div>
      <div className="text-right shrink-0">
        <p
          className={`text-xs font-semibold tabular-nums ${
            pnl !== null ? (pnl >= 0 ? "text-emerald-400" : "text-red-400") : "muted-text"
          }`}
        >
          {pnl !== null ? `${pnl >= 0 ? "+" : ""}$${formatCompact(pnl)}` : "--"}
        </p>
        <p className="text-[0.62rem] muted-text tabular-nums">
          B {formatCompact(trader.buyVolumeUsd)} · S{" "}
          {formatCompact(trader.sellVolumeUsd)}
        </p>
      </div>
    </li>
  );
}

function SmartCount({
  label,
  count,
  highlight = false,
}: {
  label: string;
  count: number;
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
          highlight ? "text-gold" : count > 0 ? "text-white" : "muted-text"
        }`}
      >
        {count}
      </div>
      <div
        className={`text-[0.58rem] uppercase tracking-widest ${
          highlight ? "text-gold/80" : "muted-text"
        }`}
      >
        {label}
      </div>
    </div>
  );
}

export function GmgnIntelPanel() {
  const { data, reload } = useGmgnIntel();
  const intel: GmgnIntel | null = data.intel;

  const smartTotal =
    (intel?.walletTags.smart ?? 0) +
    (intel?.walletTags.renowned ?? 0) +
    (intel?.walletTags.whale ?? 0);

  return (
    <GlassCard>
      <div className="flex items-center justify-between mb-3">
        <h3 className="text-sm font-bold uppercase tracking-widest">
          Smart Money
        </h3>
        <div className="flex items-center gap-1.5">
          <Badge variant="gray" className="!text-[0.55rem]">
            GMGN Radar
          </Badge>
          <UsersIcon className="h-4 w-4 muted-text" />
        </div>
      </div>

      <DataState
        status={data.status === "ready" ? "ready" : "unavailable"}
        loadingLines={4}
        loadingMessage="Scanning wallet labels..."
        onRetry={reload}
        unavailableMessage="GMGN radar unavailable right now."
      >
        {intel ? (
          <>
            <div className="flex gap-1.5 mb-3">
              <SmartCount
                label="Smart"
                count={intel.walletTags.smart}
                highlight={intel.walletTags.smart > 0}
              />
              <SmartCount
                label="KOL"
                count={intel.walletTags.renowned}
                highlight={intel.walletTags.renowned > 0}
              />
              <SmartCount
                label="Whales"
                count={intel.walletTags.whale}
                highlight={intel.walletTags.whale > 0}
              />
              <SmartCount
                label="Snipers"
                count={intel.walletTags.sniper}
                highlight={false}
              />
            </div>

            <p className="text-[0.68rem] muted-text leading-relaxed mb-3">
              {smartTotal > 0 ? (
                <span className="text-gold font-semibold">
                  {smartTotal} smart-money wallet
                  {smartTotal !== 1 ? "s" : ""} observe MuloCoin.
                </span>
              ) : (
                <>
                  No flagged smart-money wallets hold MuloCoin yet. The big
                  holder is the bonding-curve pool (98.86%).
                </>
              )}
            </p>

            {intel.traders.length === 0 ? (
              <EmptyState
                title="Only the pool"
                message="Wallet-level trade labels appear as activity grows."
              />
            ) : (
              <ul className="space-y-1.5 max-h-[320px] overflow-y-auto pr-1">
                {intel.traders.slice(0, 8).map((trader) => (
                  <TraderRow key={trader.address} trader={trader} />
                ))}
              </ul>
            )}
          </>
        ) : null}
      </DataState>
    </GlassCard>
  );
}