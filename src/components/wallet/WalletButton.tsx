"use client";

import { useEffect, useState } from "react";
import { useWallet } from "@solana/wallet-adapter-react";
import { useWalletConnection } from "@/hooks/useWalletConnection";
import { formatSolShort, formatMulo, formatUsd, shortenAddress } from "@/lib/formatting";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { useToast } from "@/components/ui/toast";
import { WalletModal } from "@/components/wallet/WalletModal";
import { buildExplorerUrl } from "@/lib/wallet/wallet-service";

function WalletIcon() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <rect x="3" y="6" width="18" height="13" rx="3" />
      <path d="M15.5 12h.01" strokeWidth="3" />
    </svg>
  );
}

export function WalletButton() {
  const { connected, publicKey, wallet, disconnect } = useWallet();
  const { walletState, refresh } = useWalletConnection();
  const { notify } = useToast();
  const [modalOpen, setModalOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!connected) {
      window.setTimeout(() => setMenuOpen(false), 0);
    }
  }, [connected]);

  if (!connected || !publicKey) {
    return (
      <>
        <Button variant="gold" onClick={() => setModalOpen(true)}>
          <WalletIcon />
          Connect Wallet
        </Button>
        <WalletModal open={modalOpen} onClose={() => setModalOpen(false)} />
      </>
    );
  }

  const address = publicKey.toBase58();
  const short = shortenAddress(address);
  const walletName = walletState.walletName ?? wallet?.adapter.name ?? "Wallet";
  const wrongNetwork = walletState.network === "wrong-network";

  async function copyAddress(addressValue: string) {
    try {
      await navigator.clipboard.writeText(addressValue);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    } catch {
      notify({ title: "Copy failed", message: "Could not copy address.", variant: "error" });
    }
  }

  async function handleDisconnect() {
    await disconnect();
    setMenuOpen(false);
    notify({ title: "Wallet disconnected", variant: "info" });
  }

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setMenuOpen((v) => !v)}
        aria-expanded={menuOpen}
        aria-haspopup="menu"
        className="btn btn-gold !py-2 !px-3"
      >
        <span
          className={`h-1.5 w-1.5 rounded-full ${
            wrongNetwork ? "bg-red-400" : "bg-black pulse-dot"
          }`}
          aria-hidden
        />
        <span className="hidden md:inline uppercase tracking-widest text-xs">
          {walletName}
        </span>
        <span className="tabular-nums">{short}</span>
        {(walletState.totalSol ?? walletState.solBalance) !== null && (
          <span
            className="hidden lg:inline opacity-90 text-xs tabular-nums"
            title="Total SOL = spendable SOL + liquid-staked SOL (mSOL + JitoSOL)"
          >
            {formatSolShort(walletState.totalSol ?? walletState.solBalance)}
            {walletState.totalSol !== null ? " total" : ""}
          </span>
        )}
        {walletState.muloBalance !== null && (
          <span className="hidden lg:inline opacity-90 text-xs tabular-nums">
            {formatMulo(walletState.muloBalance)} MULO
          </span>
        )}
        {walletState.portfolioValueUsd !== null && (
          <span className="hidden sm:inline opacity-80 text-xs">
            ≈{formatUsd(walletState.portfolioValueUsd, { compact: true })}
          </span>
        )}
      </button>

      {menuOpen && (
        <>
          <div
            className="fixed inset-0 z-30"
            onClick={() => setMenuOpen(false)}
            aria-hidden
          />
          <div
            role="menu"
            className="absolute right-0 top-full mt-2 z-40 w-80 glass-card p-4 toast-enter"
          >
            <div className="flex items-center gap-3">
              <span className="grid h-9 w-9 place-items-center rounded-xl border border-white/10 bg-white/5 text-gold-strong text-sm font-bold">
                {walletName.charAt(0)}
              </span>
              <div className="flex-1">
                <p className="text-sm font-bold text-foreground">{walletName}</p>
                <p className="text-[0.65rem] uppercase tracking-widest text-muted">
                  Connected
                </p>
              </div>
              <Badge variant="green" pulse>
                Solana
              </Badge>
            </div>

            <div className="mt-4">
              <p className="text-[0.62rem] uppercase tracking-widest muted-text">
                Address
              </p>
              <div className="mt-1 flex items-center justify-between gap-2">
                <p className="text-sm font-mono text-foreground">{address}</p>
                <button
                  type="button"
                  onClick={() => void copyAddress(address)}
                  className="shrink-0 text-[0.65rem] font-bold uppercase tracking-widest text-gold-strong hover:text-foreground"
                >
                  {copied ? "Copied" : "Copy"}
                </button>
              </div>
            </div>

            <div className="mt-4 space-y-2.5">
              {[
                {
                  label: "SOL (spendable)",
                  balance: walletState.solBalance,
                  balanceText: formatSolShort(walletState.solBalance),
                  valueUsd: walletState.solValueUsd,
                },
                ...(walletState.marinadeStakedSol !== null
                  ? [{
                      label: "Staked (mSOL)",
                      balance: walletState.marinadeStakedSol,
                      balanceText: formatSolShort(walletState.marinadeStakedSol),
                      valueUsd: null,
                    }]
                  : []),
                ...(walletState.jitoStakedSol !== null
                  ? [{
                      label: "Staked (JitoSOL)",
                      balance: walletState.jitoStakedSol,
                      balanceText: formatSolShort(walletState.jitoStakedSol),
                      valueUsd: null,
                    }]
                  : []),
                ...(walletState.liquidStakedSol !== null && walletState.liquidStakedValueUsd !== null
                  ? [{
                      label: "Total staked",
                      balance: walletState.liquidStakedSol,
                      balanceText: formatSolShort(walletState.liquidStakedSol),
                      valueUsd: walletState.liquidStakedValueUsd,
                    }]
                  : []),
                ...(walletState.totalSol !== null
                  ? [{
                      label: "Total SOL",
                      balance: walletState.totalSol,
                      balanceText: formatSolShort(walletState.totalSol),
                      valueUsd: null,
                    }]
                  : []),
                {
                  label: "MULO",
                  balance: walletState.muloBalance,
                  balanceText: `${formatMulo(walletState.muloBalance)} MULO`,
                  valueUsd: walletState.muloValueUsd,
                },
              ].map((row) => (
                <div key={row.label} className="flex justify-between items-center text-sm">
                  <span className="muted-text">{row.label}</span>
                  <span className="flex flex-col items-end gap-0.5">
                    <span className="font-semibold tabular-nums">
                      {row.balance !== null
                        ? row.balanceText
                        : walletState.balancesStatus === "loading"
                          ? "Loading balance..."
                          : "--"}
                    </span>
                    {row.balance !== null && row.valueUsd !== null && (
                      <span className="text-[0.65rem] tabular-nums text-gold-strong/80">
                        ≈ {formatUsd(row.valueUsd)}
                      </span>
                    )}
                  </span>
                </div>
              ))}
              {(walletState.solBalance !== null || walletState.muloBalance !== null) && (
                <div className="flex justify-between items-center text-sm">
                  <span className="muted-text">Portfolio</span>
                  <span className="font-semibold tabular-nums text-gold-strong">
                    {walletState.portfolioValueUsd !== null
                      ? `$${walletState.portfolioValueUsd.toLocaleString(undefined, {
                          maximumFractionDigits: 2,
                        })}`
                      : "Unavailable"}
                  </span>
                </div>
              )}
              <div className="flex items-center justify-between text-xs muted-text">
                <span>Network</span>
                <span className={wrongNetwork ? "font-bold text-red-400" : "font-semibold"}>
                  {wrongNetwork ? "Wrong network" : "Mainnet Beta"}
                </span>
              </div>
            </div>

            {wrongNetwork && (
              <div className="mt-4 rounded-2xl border border-red-400/30 bg-red-400/10 px-4 py-3 text-xs font-semibold text-red-300">
                Wrong network — Please switch your wallet to Solana Mainnet.
              </div>
            )}

            <div className="mt-4 grid grid-cols-2 gap-2">
              <Button
                variant="ghost"
                size="sm"
                onClick={() => window.open(buildExplorerUrl("address", address), "_blank", "noopener,noreferrer")}
              >
                Explorer
              </Button>
              <Button variant="ghost" size="sm" onClick={() => void refresh()}>
                Refresh
              </Button>
            </div>
            <div className="mt-2">
              <Button
                variant="danger"
                size="sm"
                className="w-full"
                onClick={handleDisconnect}
              >
                Disconnect
              </Button>
            </div>
          </div>
        </>
      )}
    </div>
  );
}