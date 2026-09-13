"use client";

import { useTokenMetadata } from "@/hooks/useTokenMetadata";
import { useMarketData } from "@/hooks/useMarketData";
import { TokenLogo } from "@/components/ui/TokenLogo";
import { CopyButton } from "@/components/ui/CopyButton";
import { AnimatedNumber } from "@/components/ui/AnimatedNumber";
import { DataState } from "@/components/ui/DataState";
import {
  formatCompact,
  formatNumber,
  formatSolShort,
  explorerTokenUrl,
} from "@/lib/formatting";
import { NETWORK_DISPLAY } from "@/lib/constants";
import { ExternalIcon } from "@/components/ui/icons";

export function TokenCard() {
  const { data, reload } = useTokenMetadata();
  const { data: market } = useMarketData();

  const explorerUrl = explorerTokenUrl(data.mint);

  return (
    <div className="glass-card p-4 flex flex-col gap-3">
      <div className="flex items-center gap-4">
        <TokenLogo size={52} />
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <h2 className="text-xl font-bold">{data.name}</h2>
            <span className="gold-text font-semibold">{data.symbol}</span>
          </div>
          <p className="muted-text text-xs mt-0.5">{NETWORK_DISPLAY}</p>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div className="rounded-lg border border-white/5 bg-white/[0.03] px-3 py-2">
          <p className="muted-text text-[0.65rem] uppercase tracking-widest">
            Price (SOL)
          </p>
          <p className="mt-1 text-base font-bold tabular-nums text-gold-strong">
            <AnimatedNumber
              value={market.priceSol}
              format={(v) => formatSolShort(v)}
            />
          </p>
        </div>
        <div className="rounded-lg border border-white/5 bg-white/[0.03] px-3 py-2">
          <p className="muted-text text-[0.65rem] uppercase tracking-widest">
            Price (USD)
          </p>
          <p className="mt-1 text-base font-bold tabular-nums">
            <AnimatedNumber
              value={market.priceUsd}
              format={(v) => `$${formatNumber(v, 6)}`}
            />
          </p>
        </div>
      </div>

      <DataState
        status={data.status}
        loadingMessage="Loading on-chain metadata..."
        errorMessage={data.error ?? "Failed to load token metadata"}
        onRetry={reload}
        unavailableMessage={data.error ?? "Awaiting on-chain data"}
      >
        <dl className="space-y-3 text-sm">
          <div>
            <dt className="muted-text text-[0.65rem] uppercase tracking-widest mb-1">
              Mint
            </dt>
            <dd className="flex items-center gap-2 font-mono text-xs text-foreground/90 break-all">
              <span className="truncate">{data.mint}</span>
              <CopyButton value={data.mint} className="shrink-0" />
            </dd>
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <dt className="muted-text text-[0.65rem] uppercase tracking-widest mb-1">
                Supply
              </dt>
              <dd className="font-semibold tabular-nums">
                {data.supply > 0 ? formatCompact(data.supply) : "--"}
              </dd>
            </div>
            <div>
              <dt className="muted-text text-[0.65rem] uppercase tracking-widest mb-1">
                Decimals
              </dt>
              <dd className="font-semibold tabular-nums">{data.decimals}</dd>
            </div>
          </div>
          {data.description && (
            <div>
              <dt className="muted-text text-[0.65rem] uppercase tracking-widest mb-1">
                About
              </dt>
              <dd className="text-xs muted-text leading-relaxed line-clamp-3">
                {data.description}
              </dd>
            </div>
          )}
        </dl>
      </DataState>

      <a
        href={explorerUrl}
        target="_blank"
        rel="noopener noreferrer"
        className="btn btn-ghost text-xs"
      >
        View on Solana Explorer <ExternalIcon className="h-3.5 w-3.5" />
      </a>
    </div>
  );
}