"use client";

import { useMemo } from "react";
import { useWalletConnection } from "@/hooks/useWalletConnection";
import { useRecentTrades } from "@/hooks/useRecentTrades";
import { GlassCard } from "@/components/ui/GlassCard";
import { StatCard } from "@/components/ui/StatCard";
import { ProgressBar } from "@/components/ui/ProgressBar";
import { EmptyState } from "@/components/ui/EmptyState";
import { Badge } from "@/components/ui/Badge";
import { PageHeader } from "@/components/ui/PageHeader";
import { CopyButton } from "@/components/ui/CopyButton";
import { WalletButton } from "@/components/wallet/WalletButton";
import {
  formatSolShort,
  formatMulo,
  formatUsd,
  formatRelativeTime,
  shortenAddress,
  explorerAccountUrl,
} from "@/lib/formatting";

export function PortfolioPageClient() {
  const { walletState } = useWalletConnection();
  const { data: trades } = useRecentTrades();

  const { connected, publicKey, solBalance, muloBalance, solValueUsd, muloValueUsd } =
    walletState;

  const totalUsd =
    solValueUsd !== null || muloValueUsd !== null
      ? (solValueUsd ?? 0) + (muloValueUsd ?? 0)
      : null;

  const sessionTrades = useMemo(() => {
    if (!publicKey || !trades.trades.length) return [];
    return trades.trades.filter((t) => t.wallet === publicKey);
  }, [trades.trades, publicKey]);

  const allocationSol =
    totalUsd !== null && totalUsd > 0
      ? ((solValueUsd ?? 0) / totalUsd) * 100
      : 0;

  const allocationMulo =
    totalUsd !== null && totalUsd > 0
      ? ((muloValueUsd ?? 0) / totalUsd) * 100
      : 0;

  return (
    <div className="space-y-6">
      <PageHeader
        image={{
          src: "/branding/mulocoin-art-1.jpg",
          alt: "MuloCoin art",
          width: 335,
          height: 291,
        }}
        title="Portfolio"
        subtitle="Your wallet holdings and MuloCoin positions on Solana Mainnet Beta."
        right={
          connected ? (
            <Badge variant="green" pulse>
              Wallet Connected
            </Badge>
          ) : (
            <Badge variant="gray">Disconnected</Badge>
          )
        }
      />

      {!connected ? (
        <GlassCard>
          <EmptyState
            title="Portfolio is private until you connect a wallet"
            message="Connect your Phantom wallet to view balances, allocation and session activity."
          />
          <div className="mt-4 flex justify-center">
            <WalletButton />
          </div>
        </GlassCard>
      ) : (
        <>
          <section aria-label="Portfolio stats">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <StatCard
                label="Total Value (USD)"
                value={totalUsd !== null ? formatUsd(totalUsd) : "--"}
                sub={
                  totalUsd !== null
                    ? undefined
                    : "Awaits verified price"
                }
                accent={totalUsd !== null}
              />
              <StatCard
                label="SOL Balance"
                value={formatSolShort(solBalance)}
                sub={
                  <div className="space-y-0.5">
                    <span className="block text-gold-strong/80 font-semibold">
                      {solValueUsd !== null
                        ? `≈ ${formatUsd(solValueUsd)}`
                        : "USD unavailable"}
                    </span>
                    {publicKey && (
                      <a
                        href={explorerAccountUrl(publicKey)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="block underline underline-offset-2 decoration-white/20 hover:decoration-white/50"
                      >
                        {shortenAddress(publicKey)}
                      </a>
                    )}
                  </div>
                }
              />
              <StatCard
                label="MULO Balance"
                value={
                  muloBalance !== null
                    ? `${formatMulo(muloBalance)} MULO`
                    : "--"
                }
                sub={
                  muloValueUsd !== null ? (
                    <span className="text-gold-strong/80 font-semibold">
                      ≈ {formatUsd(muloValueUsd)}
                    </span>
                  ) : undefined
                }
              />
              <StatCard
                label="24h P&L"
                value="--"
                sub="Insufficient historical data"
              />
            </div>
          </section>

          <GlassCard>
            <h4 className="text-sm font-bold uppercase tracking-widest mb-4">
              Allocation
            </h4>
            <div className="space-y-5">
              <div>
                <div className="flex items-center justify-between text-sm mb-2">
                  <span className="muted-text font-semibold">SOL</span>
                  <span className="flex flex-col items-end gap-0.5">
                    <span className="tabular-nums font-semibold">
                      {formatSolShort(solBalance)}
                    </span>
                    {solValueUsd !== null && (
                      <span className="text-xs muted-text tabular-nums">
                        ≈ {formatUsd(solValueUsd)}
                      </span>
                    )}
                  </span>
                </div>
                <ProgressBar value={allocationSol} color="#9945ff" />
              </div>
              <div>
                <div className="flex items-center justify-between text-sm mb-2">
                  <span className="muted-text font-semibold">MULO</span>
                  <span className="flex flex-col items-end gap-0.5">
                    <span className="tabular-nums font-semibold">
                      {muloBalance !== null
                        ? `${formatMulo(muloBalance)} MULO`
                        : "--"}
                    </span>
                    {muloValueUsd !== null && (
                      <span className="text-xs muted-text tabular-nums">
                        ≈ {formatUsd(muloValueUsd)}
                      </span>
                    )}
                  </span>
                </div>
                <ProgressBar value={allocationMulo} color="#d4af37" />
              </div>
            </div>
            <p className="mt-4 text-xs muted-text">
              Allocation shares reflect USD value of each asset.
            </p>
          </GlassCard>

          <GlassCard>
            <h4 className="text-sm font-bold uppercase tracking-widest mb-3">
              Wallet Details
            </h4>
            <div className="flex items-center gap-3">
              <span className="font-mono text-sm text-foreground truncate">
                {publicKey}
              </span>
              {publicKey && <CopyButton value={publicKey} />}
              {publicKey && (
                <a
                  href={explorerAccountUrl(publicKey)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="icon-btn shrink-0"
                  aria-label="View wallet on Solana Explorer"
                >
                  <svg
                    width="14"
                    height="14"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    aria-hidden
                  >
                    <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" />
                    <polyline points="15 3 21 3 21 9" />
                    <line x1="10" y1="14" x2="21" y2="3" />
                  </svg>
                </a>
              )}
            </div>
          </GlassCard>

          <GlassCard>
            <h4 className="text-sm font-bold uppercase tracking-widest mb-4">
              Session Activity
            </h4>
            {sessionTrades.length === 0 ? (
              <EmptyState
                title="No session activity yet"
                message="Trades from this wallet will appear here during the current session."
              />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm" role="table">
                  <thead>
                    <tr>
                      <th className="th-dark text-left py-2 px-3">Type</th>
                      <th className="th-dark text-left py-2 px-3">Amount</th>
                      <th className="th-dark text-left py-2 px-3">Time</th>
                    </tr>
                  </thead>
                  <tbody>
                    {sessionTrades.map((t) => (
                      <tr
                        key={t.signature}
                        className="border-t border-white/5"
                      >
                        <td className="td-dark py-2.5 px-3">
                          <Badge
                            variant={
                              t.side === "buy"
                                ? "green"
                                : t.side === "sell"
                                  ? "red"
                                  : "gray"
                            }
                          >
                            {t.side === "transfer"
                              ? "MOVED"
                              : t.side.toUpperCase()}
                          </Badge>
                        </td>
                        <td className="td-dark py-2.5 px-3 tabular-nums">
                          {t.amountSol !== null
                            ? formatSolShort(t.amountSol)
                            : "--"}
                        </td>
                        <td className="td-dark py-2.5 px-3 muted-text">
                          {formatRelativeTime(t.time)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </GlassCard>
        </>
      )}
    </div>
  );
}
