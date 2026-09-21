"use client";

import { useWallet } from "@solana/wallet-adapter-react";
import { useWalletConnection } from "@/hooks/useWalletConnection";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { CopyButton } from "@/components/ui/CopyButton";
import {
  formatMulo,
  formatNumber,
  formatSolShort,
  formatUsd,
  shortenAddress,
} from "@/lib/formatting";
import { buildExplorerUrl } from "@/lib/wallet/wallet-service";

export function WalletBalanceCard() {
  const { connected, publicKey, wallet } = useWallet();
  const { walletState, refresh } = useWalletConnection();

  if (!connected || !publicKey) return null;

  const address = publicKey.toBase58();
  const walletName = walletState.walletName ?? wallet?.adapter.name ?? "Wallet";
  const wrongNetwork = walletState.network === "wrong-network";
  const loading = walletState.balancesStatus === "loading";
  const failed = walletState.balancesStatus === "error";

  return (
    <section className="glass-card p-4 md:p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span className="grid h-8 w-8 place-items-center rounded-xl border border-white/10 bg-white/5 text-gold-strong text-xs font-bold">
              {walletName.charAt(0)}
            </span>
            <div className="min-w-0">
              <p className="text-sm font-bold text-foreground truncate">
                {walletName}
              </p>
              <div className="flex items-center gap-1.5">
                <span className="font-mono text-[0.7rem] muted-text">
                  {shortenAddress(address)}
                </span>
                <CopyButton value={address} label="Copy" className="!p-0 text-[0.6rem]" />
              </div>
            </div>
          </div>
          <div className="mt-2 flex items-center gap-1.5">
            <Badge variant="green" pulse>
              Connected
            </Badge>
            <Badge variant={wrongNetwork ? "red" : "gray"}>
              {wrongNetwork ? "Wrong network" : "Solana Mainnet"}
            </Badge>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <Button
            variant="ghost"
            size="sm"
            className="!px-3"
            onClick={() => void refresh()}
          >
            Refresh
          </Button>
          <Button
            variant="ghost"
            size="sm"
            className="!px-3"
            onClick={() =>
              window.open(
                buildExplorerUrl("address", address),
                "_blank",
                "noopener,noreferrer"
              )
            }
          >
            Explorer
          </Button>
        </div>
      </div>

      <div className="mt-4 rounded-xl border border-gold/20 bg-gradient-to-r from-gold/10 via-transparent to-gold/10 px-4 py-3">
        <p className="muted-text text-[0.62rem] uppercase tracking-widest">
          MULO Balance
        </p>
        <div className="mt-1 flex items-baseline gap-2">
          <span className="text-2xl md:text-3xl font-black tabular-nums text-gold-strong">
            {loading ? "…" : formatMulo(walletState.muloBalance)}
          </span>
          <span className="text-sm font-bold uppercase tracking-widest text-foreground/70">
            MULO
          </span>
        </div>
        {!loading && (
          <p className="mt-1 text-sm font-bold tabular-nums text-gold/80">
            {walletState.muloValueUsd !== null
              ? formatUsd(walletState.muloValueUsd)
              : "USD unavailable"}
          </p>
        )}
      </div>

      <div className="mt-3 grid grid-cols-2 md:grid-cols-4 gap-2">
        <div className="rounded-lg border border-white/5 bg-white/[0.03] px-3 py-2">
          <p className="muted-text text-[0.62rem] uppercase tracking-widest">SOL</p>
          <p className="mt-0.5 text-sm font-bold tabular-nums">
            {loading ? "…" : formatSolShort(walletState.solBalance)}
          </p>
          <p className="mt-0.5 text-xs tabular-nums muted-text">
            {loading
              ? "…"
              : walletState.solValueUsd !== null
                ? `≈ ${formatUsd(walletState.solValueUsd)}`
                : "USD unavailable"}
          </p>
        </div>
        <div className="rounded-lg border border-white/5 bg-white/[0.03] px-3 py-2">
          <p className="muted-text text-[0.62rem] uppercase tracking-widest">MUVA</p>
          <p className="mt-0.5 text-sm font-bold tabular-nums">
            {loading
              ? "…"
              : walletState.muvaBalance !== null
                ? `${formatNumber(walletState.muvaBalance, 2)}`
                : "--"}
          </p>
        </div>
        <div className="rounded-lg border border-white/5 bg-white/[0.03] px-3 py-2">
          <p className="muted-text text-[0.62rem] uppercase tracking-widest">
            Portfolio (USD)
          </p>
          <p className="mt-0.5 text-sm font-bold tabular-nums text-gold-strong">
            {loading
              ? "…"
              : walletState.portfolioValueUsd !== null
                ? `$${formatNumber(walletState.portfolioValueUsd, 2)}`
                : "--"}
          </p>
        </div>
        <div className="rounded-lg border border-white/5 bg-white/[0.03] px-3 py-2">
          <p className="muted-text text-[0.62rem] uppercase tracking-widest">
            Updated
          </p>
          <p className="mt-0.5 text-sm font-bold tabular-nums">
            {walletState.lastUpdated
              ? new Date(walletState.lastUpdated).toLocaleTimeString(undefined, {
                  hour: "2-digit",
                  minute: "2-digit",
                })
              : "--"}
          </p>
        </div>
      </div>

      {failed && (
        <p className="mt-3 text-xs font-semibold text-amber-400">
          Balance unavailable right now — refreshing automatically…
        </p>
      )}
      {wrongNetwork && (
        <p className="mt-3 rounded-xl border border-red-400/30 bg-red-400/10 px-3 py-2 text-xs font-semibold text-red-300">
          Wrong network — switch your wallet to Solana Mainnet to see balances.
        </p>
      )}
    </section>
  );
}