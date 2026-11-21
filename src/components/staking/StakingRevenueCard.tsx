"use client";

import { GlassCard } from "@/components/ui/GlassCard";
import { useStakingBuybackVault } from "@/hooks/useStakingBuybackVault";
import { formatNumber, shortenAddress } from "@/lib/formatting";
import { buildExplorerUrl } from "@/lib/wallet/wallet-service";

/**
 * Plain-English, read-only transparency panel for the MULO buyback funded by
 * staking deposit fees. Every figure comes from the live on-chain balance of
 * the buyback wallet — nothing is estimated or projected.
 */
export function StakingRevenueCard() {
  const { data, loading, error } = useStakingBuybackVault();
  const progress =
    data && data.thresholdSol > 0
      ? Math.min(100, Math.max(0, (data.balanceSol / data.thresholdSol) * 100))
      : 0;

  return (
    <GlassCard className="space-y-2" id="staking-buyback">
      <div>
        <div className="text-sm font-semibold text-foreground">How your stake fee helps MULO</div>
        <div className="text-xs muted-text">
          A small, disclosed fee on deposits (never on withdrawals) pays for the platform and buys
          MULO. Simple version: you stake, the platform earns a little, and part of that buys MULO
          to burn — fewer MULO in circulation.
        </div>
      </div>

      {loading && !data && <div className="text-xs muted-text">Reading the buyback wallet…</div>}

      {error && !data && (
        <div className="text-xs text-rose-300">Buyback wallet is temporarily unreadable: {error}</div>
      )}

      {data && (
        <div className="space-y-2">
          <div className="grid grid-cols-2 gap-x-4 gap-y-1 text-xs">
            <div className="muted-text">Buyback wallet</div>
            <div className="text-right">
              <a
                href={buildExplorerUrl("address", data.address)}
                target="_blank"
                rel="noreferrer"
                className="text-gold hover:underline"
              >
                {shortenAddress(data.address)}
              </a>
            </div>
            <div className="muted-text">Balance (real, on-chain)</div>
            <div className="text-right font-semibold tabular-nums text-foreground">
              {formatNumber(data.balanceSol, 6)} SOL
            </div>
            <div className="muted-text">Buyback threshold</div>
            <div className="text-right tabular-nums text-foreground">
              {formatNumber(data.thresholdSol, 6)} SOL
            </div>
            <div className="muted-text">Fee routed here</div>
            <div className="text-right tabular-nums text-foreground">{data.buybackFeePct}% of each deposit</div>
          </div>

          <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/10" aria-hidden="true">
            <div className="h-full rounded-full bg-gold transition-all" style={{ width: `${progress}%` }} />
          </div>
          <div className="text-[0.65rem] muted-text">
            {data.status === "threshold_reached"
              ? "Threshold reached — the team can now buy MULO on the open market and burn it."
              : `${progress.toFixed(1)}% of the way to the next buyback. Nothing is invented or projected.`}
          </div>
        </div>
      )}

      <div className="text-[0.6rem] muted-text italic">
        Buys and burns are executed manually by the team, never automatically by this website. This
        wallet may also receive other platform fees. MuloCoin never takes custody of your stake.
      </div>
    </GlassCard>
  );
}
