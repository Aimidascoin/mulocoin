"use client";

import { useBuybackVault } from "@/hooks/useBuybackVault";
import { usePrices } from "@/context/prices/PriceProvider";
import { GlassCard } from "@/components/ui/GlassCard";
import { DataState } from "@/components/ui/DataState";
import { Badge } from "@/components/ui/Badge";
import { formatNumber, formatUsd } from "@/lib/formatting";
import { MULOCOIN } from "@/lib/mulocoin";

export function BuybackVaultCard() {
  const { data, reload } = useBuybackVault();
  const { prices } = usePrices();

  const reached = data.vaultStatus === "threshold_reached";

  return (
    <GlassCard>
      <div className="flex items-center justify-between mb-3">
        <h3 className="text-sm font-bold uppercase tracking-widest">
          Buyback Vault
        </h3>
      </div>

      <DataState
        status={data.status}
        loadingLines={3}
        loadingMessage="Loading buyback vault..."
        onRetry={reload}
        unavailableMessage="Buyback vault data unavailable — awaiting configured vault account"
      >
        <div className="space-y-3">
          <div className="flex items-center justify-between">
                <div>
                  <p className="muted-text text-[0.65rem] uppercase tracking-widest mb-1">
                    Balance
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
                </div>
                <Badge variant={reached ? "amber" : "gray"} pulse={reached}>
                  {reached ? "Threshold Reached" : "Waiting"}
                </Badge>
              </div>

              <p className="text-xs muted-text">
                Auto-Burn Threshold:{" "}
                <span className="gold-text font-semibold">
                  {formatNumber(MULOCOIN.buybackThresholdSol, 3)} SOL
                </span>
                {prices.solUsd !== null && (
                  <span className="text-xs muted-text tabular-nums">
                    {" "}
                    · ≈ {formatUsd(MULOCOIN.buybackThresholdSol * prices.solUsd)}
                  </span>
                )}
              </p>

          {reached && (
            <p className="text-xs text-amber-400 bg-amber-500/10 border border-amber-500/30 rounded-lg px-3 py-2 leading-relaxed">
              The auto-burn threshold has been reached. Burns are only executed by
              the trading backend when it verifiably supports them — this
              dashboard does not perform burns automatically.
            </p>
          )}
        </div>
      </DataState>
    </GlassCard>
  );
}