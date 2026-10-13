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
          Buyback Fund
        </h3>
      </div>

      <DataState
        status={data.status}
        loadingLines={3}
        loadingMessage="Loading fee earnings..."
        onRetry={reload}
        unavailableMessage="Fee earnings unreadable right now."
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
                  {reached ? "Ready" : "Accumulating"}
                </Badge>
              </div>

              <p className="text-xs muted-text">
                Buyback threshold:{" "}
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

          <p className="text-xs muted-text leading-relaxed">
            Fee earnings accumulate here; the team converts them into buybacks
            past the threshold. No automatic contract — every execution is a
            public transaction, auditable on the{" "}
            <a href="/verify" className="text-gold hover:text-gold-strong font-bold">
              verify page
            </a>
            .
          </p>

          {reached && (
            <p className="text-xs text-amber-400 bg-amber-500/10 border border-amber-500/30 rounded-lg px-3 py-2 leading-relaxed">
              Earnings passed the buyback threshold. The next manual buyback
              will show up here as the balance drops and on /verify as treasury
              movement.
            </p>
          )}
        </div>
      </DataState>
    </GlassCard>
  );
}