"use client";

import { useRecentTrades, type TradesResult } from "@/hooks/useRecentTrades";
import { usePrices } from "@/context/prices/PriceProvider";
import { GlassCard } from "@/components/ui/GlassCard";
import { DataState } from "@/components/ui/DataState";
import { Badge } from "@/components/ui/Badge";
import { EmptyState } from "@/components/ui/EmptyState";
import {
  formatCompact,
  formatRelativeTime,
  formatSolShort,
  formatUsd,
  shortenAddress,
  explorerTxUrl,
} from "@/lib/formatting";
import { ExternalIcon } from "@/components/ui/icons";
import type { Trade } from "@/types";

function TradeRow({ trade }: { trade: Trade }) {
  const { prices } = usePrices();
  const variant =
    trade.side === "buy"
      ? "green"
      : trade.side === "sell"
        ? "red"
        : "gray";
  return (
    <li className="flex items-center gap-3 rounded-lg bg-white/[0.03] border border-white/5 px-3 py-2">
      <Badge variant={variant} className="shrink-0">
        {trade.side === "transfer" ? "MOVED" : trade.side.toUpperCase()}
      </Badge>
      <div className="min-w-0 flex-1">
        <div className="flex items-baseline gap-2">
          <p className="text-sm font-semibold tabular-nums">
            {trade.amountSol !== null
              ? formatSolShort(trade.amountSol)
              : "--"}
          </p>
          {trade.amountSol !== null && prices.solUsd !== null && (
            <p className="text-[0.65rem] muted-text tabular-nums">
              ≈ {formatUsd(trade.amountSol * prices.solUsd)}
            </p>
          )}
        </div>
        <p className="text-[0.68rem] muted-text tabular-nums">
          {trade.amountMulo !== null
            ? `${formatCompact(trade.amountMulo)} MULO`
            : "--"}
          {trade.amountMulo !== null && prices.muloUsd !== null && (
            <span> · ≈ {formatUsd(trade.amountMulo * prices.muloUsd)}</span>
          )}
        </p>
      </div>
      <span className="hidden sm:inline font-mono text-[0.68rem] muted-text">
        {shortenAddress(trade.wallet, 3)}
      </span>
      <span className="text-[0.68rem] muted-text whitespace-nowrap">
        {formatRelativeTime(trade.time)}
      </span>
      <a
        href={explorerTxUrl(trade.signature)}
        target="_blank"
        rel="noopener noreferrer"
        aria-label="View transaction on Solana Explorer"
        className="icon-btn shrink-0"
      >
        <ExternalIcon className="h-3.5 w-3.5" />
      </a>
    </li>
  );
}

export function RecentTradesWidget({
  initial,
}: {
  initial?: TradesResult | null;
}) {
  const { data, reload } = useRecentTrades(15_000, initial);

  return (
    <GlassCard>
      <div className="flex items-center justify-between mb-3">
        <h3 className="text-sm font-bold uppercase tracking-widest">
          Recent Trades
        </h3>
        {data.status === "ready" && data.trades.length > 0 && (
          <span className="rounded-full bg-gold/10 border border-gold/20 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider gold-text tabular-nums">
            {formatCompact(data.trades.length)} all-time
          </span>
        )}
      </div>

      <DataState
        status={data.status}
        loadingLines={4}
        loadingMessage="Subscribing to on-chain activity..."
        onRetry={reload}
        unavailableMessage="Trade feed awaits a verified trading program address"
      >
        {data.trades.length === 0 ? (
          <EmptyState
            title="No trades yet"
            message="Trading activity will appear here once verified MuloCoin transactions are detected."
          />
        ) : (
          <ul className="space-y-1.5 max-h-[300px] overflow-y-auto pr-1">
            {data.trades.map((trade) => (
              <TradeRow key={trade.signature} trade={trade} />
            ))}
          </ul>
        )}
      </DataState>
    </GlassCard>
  );
}