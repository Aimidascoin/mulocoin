"use client";

import { useEffect, useMemo, useState } from "react";
import { useWallet, useConnection } from "@solana/wallet-adapter-react";
import { LAMPORTS_PER_SOL, StakeProgram } from "@solana/web3.js";
import { useWalletConnection } from "@/hooks/useWalletConnection";
import { useRecentTrades } from "@/hooks/useRecentTrades";
import { usePrices } from "@/context/prices/PriceProvider";
import { GlassCard } from "@/components/ui/GlassCard";
import { StatCard } from "@/components/ui/StatCard";
import { ProgressBar } from "@/components/ui/ProgressBar";
import { EmptyState } from "@/components/ui/EmptyState";
import { Badge } from "@/components/ui/Badge";
import { PageHeader } from "@/components/ui/PageHeader";
import { CopyButton } from "@/components/ui/CopyButton";
import { WalletButton } from "@/components/wallet/WalletButton";
import Link from "next/link";
import {
  formatSolShort,
  formatMulo,
  formatUsd,
  formatRelativeTime,
  shortenAddress,
  explorerAccountUrl,
} from "@/lib/formatting";

interface NativeStakeSummary {
  /** Only a summary read for the currently connected wallet may be shown. */
  address: string;
  sol: number;
  accounts: number;
}

export function PortfolioPageClient() {
  const { publicKey } = useWallet();
  const { connection } = useConnection();
  const { walletState } = useWalletConnection();
  const { data: trades } = useRecentTrades();
  const { prices } = usePrices();

  const {
    connected,
    solBalance,
    muloBalance,
    solValueUsd,
    liquidStakedValueUsd,
    muloValueUsd,
    portfolioValueUsd,
    liquidStakedSol,
    marinadeStakedSol,
    jitoStakedSol,
  } = walletState;

  const walletAddress = publicKey?.toBase58() ?? null;

  // Native stake accounts are not part of the REST wallet snapshot; read them
  // from the same cluster the wallet is connected to. Unknown stays unknown.
  const [nativeStake, setNativeStake] = useState<NativeStakeSummary | null>(
    null
  );
  useEffect(() => {
    let cancelled = false;
    if (!walletAddress) return;
    connection
      .getParsedProgramAccounts(StakeProgram.programId, {
        commitment: "confirmed",
        filters: [{ memcmp: { offset: 8, bytes: walletAddress } }],
      })
      .then((accounts) => {
        if (cancelled) return;
        setNativeStake({
          address: walletAddress,
          sol:
            accounts.reduce((sum, account) => sum + account.account.lamports, 0) /
            LAMPORTS_PER_SOL,
          accounts: accounts.length,
        });
      })
      .catch(() => {
        // Leave the previous wallet's summary in state; the address guard
        // below prevents it from ever being displayed for this wallet.
      });
    return () => {
      cancelled = true;
    };
  }, [connection, walletAddress]);

  // A summary read for a different wallet is treated as unknown.
  const currentNativeStake =
    nativeStake?.address === walletAddress ? nativeStake : null;
  const nativeSol = currentNativeStake?.sol ?? null;
  const stakedSol =
    nativeSol !== null || liquidStakedSol !== null
      ? (nativeSol ?? 0) + (liquidStakedSol ?? 0)
      : null;

  const solPrice =
    prices.solUsd && prices.solUsd > 0 ? prices.solUsd : null;
  const nativeStakedUsd =
    nativeSol !== null && solPrice !== null ? nativeSol * solPrice : null;
  const totalValueUsd =
    portfolioValueUsd !== null && nativeStakedUsd !== null
      ? portfolioValueUsd + nativeStakedUsd
      : portfolioValueUsd;

  const sessionTrades = useMemo(() => {
    if (!walletAddress || !trades.trades.length) return [];
    return trades.trades.filter((t) => t.wallet === walletAddress);
  }, [trades.trades, walletAddress]);

  const allocation = useMemo(() => {
    const base = totalValueUsd ?? 0;
    const pct = (value: number | null) =>
      base > 0 && value !== null ? Math.min(100, (value / base) * 100) : 0;
    return {
      liquid: pct(solValueUsd),
      native: pct(nativeStakedUsd),
      liquidStaked: pct(liquidStakedValueUsd),
      mulo: pct(muloValueUsd),
    };
  }, [totalValueUsd, solValueUsd, nativeStakedUsd, liquidStakedValueUsd, muloValueUsd]);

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
        subtitle="Your wallet holdings and Solana staking positions, read live from mainnet."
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
            message="Connect your Phantom or Solflare wallet to view balances, staking positions and session activity."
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
                value={totalValueUsd !== null ? formatUsd(totalValueUsd) : "--"}
                sub={
                  currentNativeStake === null
                    ? "Excludes native stakes (unavailable)"
                    : undefined
                }
                accent={totalValueUsd !== null}
              />
              <StatCard
                label="Liquid SOL"
                value={formatSolShort(solBalance)}
                sub={
                  <div className="space-y-0.5">
                    <span className="text-gold-strong/80 font-semibold">
                      {solValueUsd !== null
                        ? `≈ ${formatUsd(solValueUsd)}`
                        : "USD unavailable"}
                    </span>
                    {walletAddress && (
                      <a
                        href={explorerAccountUrl(walletAddress)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="block underline underline-offset-2 decoration-white/20 hover:decoration-white/50"
                      >
                        {shortenAddress(walletAddress)}
                      </a>
                    )}
                  </div>
                }
              />
              <StatCard
                label="Staked SOL"
                value={stakedSol !== null ? formatSolShort(stakedSol) : "--"}
                sub={
                  <span className="text-gold-strong/80 font-semibold">
                    {liquidStakedValueUsd !== null
                      ? `≈ ${formatUsd(liquidStakedValueUsd)}`
                      : "USD unavailable"}
                  </span>
                }
              />
              <StatCard
                label="MULO Balance"
                value={
                  muloBalance !== null ? `${formatMulo(muloBalance)} MULO` : "--"
                }
                sub={
                  muloValueUsd !== null ? (
                    <span className="text-gold-strong/80 font-semibold">
                      ≈ {formatUsd(muloValueUsd)}
                    </span>
                  ) : undefined
                }
              />
            </div>
          </section>

          <GlassCard>
            <div className="flex items-center justify-between mb-4">
              <h4 className="text-sm font-bold uppercase tracking-widest">
                Staking positions
              </h4>
              <Link href="/staking" className="text-xs underline underline-offset-2">
                Open staking console →
              </Link>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="rounded-xl border border-white/10 p-3">
                <p className="text-xs muted-text">Native stake accounts</p>
                <p className="font-semibold tabular-nums">
                  {nativeSol !== null ? formatSolShort(nativeSol) : "Unavailable"}
                </p>
                <p className="text-xs muted-text">
                  {currentNativeStake !== null
                    ? `${currentNativeStake.accounts} account${currentNativeStake.accounts === 1 ? "" : "s"}`
                    : "Could not read stake accounts"}
                </p>
              </div>
              <div className="rounded-xl border border-white/10 p-3">
                <p className="text-xs muted-text">Marinade (mSOL)</p>
                <p className="font-semibold tabular-nums">
                  {marinadeStakedSol !== null
                    ? formatSolShort(marinadeStakedSol)
                    : "Unavailable"}
                </p>
                <p className="text-xs muted-text">SOL equivalent</p>
              </div>
              <div className="rounded-xl border border-white/10 p-3">
                <p className="text-xs muted-text">Jito (JitoSOL)</p>
                <p className="font-semibold tabular-nums">
                  {jitoStakedSol !== null
                    ? formatSolShort(jitoStakedSol)
                    : "Unavailable"}
                </p>
                <p className="text-xs muted-text">SOL equivalent</p>
              </div>
            </div>
            <p className="mt-3 text-xs muted-text">
              A failed read shows “Unavailable”, never a fabricated zero.
            </p>
          </GlassCard>

          <GlassCard>
            <h4 className="text-sm font-bold uppercase tracking-widest mb-4">
              Allocation
            </h4>
            <div className="space-y-5">
              <div>
                <div className="flex items-center justify-between text-sm mb-2">
                  <span className="muted-text font-semibold">Liquid SOL</span>
                  <span className="tabular-nums font-semibold">
                    {formatSolShort(solBalance)}
                  </span>
                </div>
                <ProgressBar value={allocation.liquid} color="#9945ff" />
              </div>
              <div>
                <div className="flex items-center justify-between text-sm mb-2">
                  <span className="muted-text font-semibold">Native staked</span>
                  <span className="tabular-nums font-semibold">
                    {nativeSol !== null ? formatSolShort(nativeSol) : "--"}
                  </span>
                </div>
                <ProgressBar value={allocation.native} color="#14f195" />
              </div>
              <div>
                <div className="flex items-center justify-between text-sm mb-2">
                  <span className="muted-text font-semibold">Liquid staked</span>
                  <span className="tabular-nums font-semibold">
                    {liquidStakedSol !== null
                      ? formatSolShort(liquidStakedSol)
                      : "--"}
                  </span>
                </div>
                <ProgressBar value={allocation.liquidStaked} color="#38bdf8" />
              </div>
              <div>
                <div className="flex items-center justify-between text-sm mb-2">
                  <span className="muted-text font-semibold">MULO</span>
                  <span className="tabular-nums font-semibold">
                    {muloBalance !== null
                      ? `${formatMulo(muloBalance)} MULO`
                      : "--"}
                  </span>
                </div>
                <ProgressBar value={allocation.mulo} color="#d4af37" />
              </div>
            </div>
            <p className="mt-4 text-xs muted-text">
              Allocation shares reflect USD value of each asset. Native staking
              is read from your wallet’s own stake accounts.
            </p>
          </GlassCard>

          <GlassCard>
            <h4 className="text-sm font-bold uppercase tracking-widest mb-3">
              Wallet Details
            </h4>
            <div className="flex items-center gap-3">
              <span className="font-mono text-sm text-foreground truncate">
                {walletAddress}
              </span>
              {walletAddress && <CopyButton value={walletAddress} />}
              {walletAddress && (
                <a
                  href={explorerAccountUrl(walletAddress)}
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
                      <tr key={t.signature} className="border-t border-white/5">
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
                            {t.side === "transfer" ? "MOVED" : t.side.toUpperCase()}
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
