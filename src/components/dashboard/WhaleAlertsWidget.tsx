"use client";

import { useWhaleAlerts } from "@/hooks/useWhaleAlerts";
import { usePrices } from "@/context/prices/PriceProvider";
import { GlassCard } from "@/components/ui/GlassCard";
import { Badge } from "@/components/ui/Badge";
import { EmptyState } from "@/components/ui/EmptyState";
import {
  formatCompact,
  formatRelativeTime,
  formatSolShort,
  formatUsd,
  shortenAddress,
} from "@/lib/formatting";
import type { WhaleAlert } from "@/types";

function WhaleRow({ alert }: { alert: WhaleAlert }) {
  const { prices } = usePrices();
  return (
    <li className="rounded-lg bg-white/[0.03] border border-white/5 px-3 py-2">
      <div className="flex items-center justify-between gap-2">
        <Badge variant="amber">Whale Alert</Badge>
        <span className="text-[0.68rem] muted-text whitespace-nowrap">
          {formatRelativeTime(alert.time)}
        </span>
      </div>
      <div className="mt-2 text-xs space-y-1">
        <div className="flex justify-between">
          <span className="muted-text">Wallet:</span>
          <span className="font-mono">{shortenAddress(alert.wallet, 3)}</span>
        </div>
        <div className="flex justify-between">
          <span className="muted-text">Amount:</span>
          <span className="flex flex-col items-end gap-0.5">
            <span className="font-semibold gold-text tabular-nums">
              {formatCompact(alert.amountMulo)} MULO
            </span>
            {prices.muloUsd !== null && (
              <span className="tabular-nums muted-text">
                ≈ {formatUsd(alert.amountMulo * prices.muloUsd)}
              </span>
            )}
          </span>
        </div>
        {alert.valueSol !== null && (
          <div className="flex justify-between">
            <span className="muted-text">Value:</span>
            <span className="flex flex-col items-end gap-0.5">
              <span className="tabular-nums">{formatSolShort(alert.valueSol)}</span>
              {prices.solUsd !== null && (
                <span className="tabular-nums muted-text">
                  ≈ {formatUsd(alert.valueSol * prices.solUsd)}
                </span>
              )}
            </span>
          </div>
        )}
      </div>
    </li>
  );
}

export function WhaleAlertsWidget() {
  const { alerts, status, thresholdMulo } = useWhaleAlerts();

  return (
    <GlassCard>
      <div className="flex items-center justify-between mb-3">
        <h3 className="text-sm font-bold uppercase tracking-widest">
          Whale Alerts
        </h3>
      </div>

      {status === "unavailable" ? (
        <div className="py-6 text-center">
          <p className="muted-text text-sm">Awaiting on-chain data</p>
        </div>
      ) : alerts.length === 0 ? (
        <EmptyState
          title="No whale activity"
          message={`No balance increases above ${formatCompact(thresholdMulo)} MULO detected yet.`}
        />
      ) : (
        <>
          <ul className="space-y-1.5 max-h-[300px] overflow-y-auto pr-1">
            {alerts.map((alert) => (
              <WhaleRow key={alert.id} alert={alert} />
            ))}
          </ul>
          <p className="mt-2.5 text-[0.68rem] muted-text">
            Detected from verified balance increases in the largest MULO accounts.
          </p>
        </>
      )}
    </GlassCard>
  );
}