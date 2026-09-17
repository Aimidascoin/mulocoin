"use client";

import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { useWallet } from "@solana/wallet-adapter-react";
import type { WalletName } from "@solana/wallet-adapter-base";
import {
  detectWallets,
  getFriendlyError,
  getMobileWalletOpenLinks,
  launchMobileWallet,
  type WalletOption,
} from "@/lib/wallet/wallet-service";
import { useToast } from "@/components/ui/toast";
import { useAppPlatform } from "@/hooks/useAppPlatform";

const WALLETS: Array<{ name: string; url: string }> = [
  { name: "Phantom", url: "https://phantom.app/" },
  { name: "Solflare", url: "https://solflare.com/" },
  { name: "Jupiter", url: "https://jup.ag/" },
];

interface WalletModalProps {
  open: boolean;
  onClose: () => void;
}

function WalletGlyph() {
  return (
    <svg
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      <rect x="3" y="6" width="18" height="13" rx="3" />
      <path d="M15.5 12h.01" strokeWidth="2.4" />
    </svg>
  );
}

function WalletIcon({ icon, name }: { icon: string | null; name: string }) {
  const [failed, setFailed] = useState(false);
  if (!icon || failed) {
    return (
      <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-white/10 bg-white/5 text-gold-strong">
        <WalletGlyph />
      </span>
    );
  }
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={icon}
      alt={`${name} icon`}
      onError={() => setFailed(true)}
      className="h-10 w-10 shrink-0 rounded-xl object-contain"
    />
  );
}

export function WalletModal({ open, onClose }: WalletModalProps) {
  const {
    wallets,
    select,
    connect,
    connected,
    publicKey,
    connecting,
    signMessage,
    signTransaction,
  } = useWallet();
  const { notify } = useToast();
  const platform = useAppPlatform();
  const [pendingName, setPendingName] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [appMiss, setAppMiss] = useState<Record<string, boolean>>({});

  const isMobile = platform === "android" || platform === "ios";

  const options = useMemo(
    () =>
      detectWallets(
        wallets,
        {
          signMessage: Boolean(signMessage),
          signTransaction: Boolean(signTransaction),
        },
        isMobile
      ),
    [wallets, signMessage, signTransaction, isMobile]
  );

  useEffect(() => {
    if (!open) {
      window.setTimeout(() => {
        setPendingName(null);
        setError(null);
        setAppMiss({});
      }, 0);
    }
  }, [open]);

  useEffect(() => {
    if (open && connected && publicKey && !connecting) {
      onClose();
    }
  }, [open, connected, publicKey, connecting, onClose]);

  if (!open) return null;

  async function handleConnect(option: WalletOption | null, name?: string) {
    setError(null);
    setPendingName(name ?? (option ? option.name : "wallet"));
    try {
      if (option && !connected) {
        select(option.name as WalletName);
      }
      await connect();
      notify({
        title: "Wallet connected",
        variant: "success",
        message: "Your address and balances are now active.",
      });
    } catch (err) {
      setError(getFriendlyError(err));
      notify({ title: "Connection failed", message: getFriendlyError(err), variant: "error" });
    } finally {
      setPendingName(null);
    }
  }

  async function handleOpenWallet(name: string, links: { scheme: string; https: string }) {
    setAppMiss((miss) => ({ ...miss, [name]: false }));
    const opened = await launchMobileWallet(links, window, document, 1500);
    if (!opened) {
      setAppMiss((miss) => ({ ...miss, [name]: true }));
    }
  }

  return createPortal(
    <div className="fixed inset-0 z-50 flex overflow-y-auto p-4">
      <div
        className="fixed inset-0 bg-black/70 backdrop-blur-sm"
        onClick={onClose}
        aria-hidden
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Connect wallet"
        className="relative m-auto flex w-full max-w-md max-h-[calc(100dvh-2rem)] flex-col overflow-hidden rounded-3xl border border-gold/20 bg-panel p-6 md:p-8 shadow-2xl toast-enter"
      >
        <div className="hairline-gold" />
        <div className="mt-5 flex items-start justify-between gap-4">
          <div>
            <p className="text-[0.62rem] font-bold uppercase tracking-[0.3em] text-gold-strong">
              MuloCoin
            </p>
            <h2 className="mt-2 text-xl md:text-2xl font-black tracking-wide text-foreground">
              CONNECT WALLET
            </h2>
            <p className="mt-1 text-xs muted-text">
              Pick a Solana wallet. You approve the connection inside your wallet.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="grid h-8 w-8 shrink-0 place-items-center rounded-lg border border-white/10 text-muted transition hover:border-gold/40 hover:text-foreground"
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden>
              <path d="M18 6 6 18M6 6l12 12" />
            </svg>
          </button>
        </div>

        <div className="mt-6 min-h-0 flex-1 space-y-2.5 overflow-y-auto pr-1">
          {WALLETS.map((known) => {
            const detected =
              options.find((option) => option.name === known.name) ?? null;
            const mobileLinks = isMobile
              ? getMobileWalletOpenLinks(
                  known.name,
                  window.location.href,
                  window.location.origin
                )
              : null;
            const canConnect = Boolean(detected && detected.available);
            return (
              <div
                key={known.name}
                className="flex w-full items-center gap-3.5 rounded-2xl border border-white/10 bg-white/[0.03] px-4 py-3"
              >
                <WalletIcon icon={detected?.icon ?? null} name={known.name} />
                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-2">
                    <span className="text-sm font-bold text-foreground">
                      {known.name}
                    </span>
                  </span>
                  <span className="block text-[0.68rem] muted-text">
                    {canConnect && detected
                      ? detected.readyState === "Loadable"
                        ? "Ready — opens on this device"
                        : "Detected on this browser"
                      : mobileLinks
                        ? "Native Solana app"
                        : isMobile
                          ? "No native app on this device"
                          : "Browser extension required"}
                  </span>
                </span>
                <span className="flex shrink-0 flex-col items-end gap-1.5">
                  {canConnect ? (
                    <button
                      type="button"
                      disabled={connecting}
                      onClick={() => handleConnect(detected)}
                      className="rounded-full bg-gold/10 px-3 py-1 text-[0.62rem] font-bold uppercase tracking-widest text-gold-strong transition enabled:hover:bg-gold/20 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      {pendingName === known.name ? "Connecting…" : "Connect"}
                    </button>
                  ) : mobileLinks ? (
                    <>
                      <button
                        type="button"
                        onClick={() => handleOpenWallet(known.name, mobileLinks)}
                        className="rounded-full bg-gold/10 px-3 py-1 text-[0.62rem] font-bold uppercase tracking-widest text-gold-strong transition hover:bg-gold/20"
                      >
                        Open in wallet
                      </button>
                      {appMiss[known.name] && (
                        <a
                          href={mobileLinks.https}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-[0.62rem] font-semibold uppercase tracking-widest muted-text transition hover:text-foreground"
                        >
                          Didn&apos;t open? Use page ↗
                        </a>
                      )}
                    </>
                  ) : (
                    <a
                      href={known.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="rounded-full bg-gold/10 px-3 py-1 text-[0.62rem] font-bold uppercase tracking-widest text-gold-strong transition hover:bg-gold/20"
                    >
                      Get wallet ↗
                    </a>
                  )}
                </span>
              </div>
            );
          })}
        </div>

        {error && (
          <div className="mt-6 rounded-2xl border border-red-400/30 bg-red-400/10 px-4 py-3 text-xs font-semibold text-red-300">
            {error}
          </div>
        )}

        <div className="mt-6 flex items-center justify-between gap-2 text-[0.62rem] muted-text">
          <span>Non-custodial. Your keys stay with you.</span>
          <span className="uppercase tracking-widest">Solana Mainnet</span>
        </div>
      </div>
    </div>,
    document.body
  );
}