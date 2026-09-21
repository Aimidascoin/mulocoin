"use client";

import { useCreatorVault } from "@/hooks/useCreatorVault";
import { usePrices } from "@/context/prices/PriceProvider";
import { GlassCard } from "@/components/ui/GlassCard";
import { DataState } from "@/components/ui/DataState";
import { formatNumber, formatUsd } from "@/lib/formatting";

export function CreatorEarningsCard() {
  const { data, reload } = useCreatorVault();
  const { prices } = usePrices();

  return (
    <GlassCard>
      <div className="flex items-center justify-between mb-3">
        <h3 className="text-sm font-bold uppercase tracking-widest">
          Creator Earnings
        </h3>
      </div>

      <DataState
        status={data.status}
        loadingLines={3}
        loadingMessage="Loading creator vault..."
        onRetry={reload}
        unavailableMessage="Creator vault data unavailable — awaiting configured fee account"
      >
        <div className="grid grid-cols-2 gap-3">
          <div>
            <p className="muted-text text-[0.65rem] uppercase tracking-widest mb-1">
              Creator Fee Share
            </p>
            <p className="text-xl font-bold gold-text tabular-nums">
              {(data.feeShare * 100).toFixed(0)}%
            </p>
          </div>
          <div>
            <p className="muted-text text-[0.65rem] uppercase tracking-widest mb-1">
              Accumulated Fees
            </p>
            <p className="text-xl font-bold tabular-nums">
              {data.balanceSol !== null
                ? `${formatNumber(data.balanceSol, 4)} SOL`
                : "--"}
            </p>
            {data.balanceSol !== null && prices.solUsd !== null && (
              <p className="text-xs mt-1 muted-text tabular-nums">
                ≈ {formatUsd(data.balanceSol * prices.solUsd)}
              </p>
            )}
            {data.balanceSol === null && (
              <p className="text-[0.68rem] muted-text mt-1">
                Only shown from a verified vault balance
              </p>
            )}
          </div>
        </div>
      </DataState>
    </GlassCard>
  );
}