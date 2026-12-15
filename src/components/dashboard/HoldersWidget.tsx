"use client";

import { useHolders, type HoldersResult } from "@/hooks/useHolders";
import { usePrices } from "@/context/prices/PriceProvider";
import { GlassCard } from "@/components/ui/GlassCard";
import { DataState } from "@/components/ui/DataState";
import { EmptyState } from "@/components/ui/EmptyState";
import { ExternalIcon } from "@/components/ui/icons";
import {
  formatCompact,
  formatNumber,
  formatUsd,
  shortenAddress,
} from "@/lib/formatting";

export function HoldersWidget({
  limit = 10,
  initial,
}: {
  limit?: number;
  initial?: HoldersResult | null;
}) {
  const { data, reload } = useHolders(60_000, initial);
  const { prices } = usePrices();

  const show = data.holders.slice(0, limit);
  const displayedPct = show.reduce((sum, h) => sum + h.supplyPct, 0);

  return (
    <GlassCard>
      <div className="flex items-center justify-between mb-3">
        <h3 className="text-sm font-bold uppercase tracking-widest">
          Top MULO Accounts
        </h3>
        <span className="text-[0.65rem] muted-text">
          On-chain · getTokenLargestAccounts
        </span>
      </div>

      <DataState
        status={data.status}
        loadingLines={5}
        loadingMessage="Loading largest accounts..."
        onRetry={reload}
        unavailableMessage="Holder data unavailable — awaiting on-chain data"
      >
        {data.holders.length === 0 ? (
          <EmptyState
            title="No accounts found"
            message="No MULO token accounts detected yet."
          />
        ) : (
          <>
            <table className="w-full">
              <thead>
                <tr>
                  <th className="th-dark">#</th>
                  <th className="th-dark">Wallet</th>
                  <th className="th-dark text-right">Balance</th>
                  <th className="th-dark text-right">% Supply</th>
                </tr>
              </thead>
              <tbody>
                {show.map((holder) => (
                  <tr key={holder.owner}>
                    <td className="td-dark muted-text">{holder.rank}</td>
                    <td className="td-dark font-mono text-xs">
                      <a
                        href={`https://solscan.io/account/${holder.owner}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-foreground hover:text-gold-strong transition-colors"
                      >
                        {shortenAddress(holder.owner)}
                        <ExternalIcon className="h-3 w-3" />
                      </a>
                    </td>
                    <td className="td-dark text-right tabular-nums font-medium">
                      {formatCompact(holder.balanceMulo)}
                      {prices.muloUsd !== null && (
                        <span className="block text-[0.62rem] muted-text">
                          ≈ {formatUsd(holder.balanceMulo * prices.muloUsd)}
                        </span>
                      )}
                    </td>
                    <td className="td-dark text-right tabular-nums gold-text">
                      {formatNumber(holder.supplyPct, 2)}%
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <div className="mt-2.5 flex items-center justify-between px-1 text-xs muted-text">
              <span>
                Top {Math.min(show.length, data.holders.length)} accounts
              </span>
              <span className="font-semibold tabular-nums gold-text">
                {formatNumber(displayedPct, 2)}% of supply
              </span>
            </div>
            {data.holderCount !== null && (
              <p className="mt-2 text-[0.68rem] muted-text">
                {formatNumber(data.holderCount, 0)} non-zero token accounts
                {data.externalHolders !== null && (
                  <>
                    {" "}
                    · {formatNumber(data.externalHolders, 0)} non-vault holder
                    wallets (excludes the protocol launch reserve)
                  </>
                )}
                .
              </p>
            )}
          </>
        )}
      </DataState>
    </GlassCard>
  );
}