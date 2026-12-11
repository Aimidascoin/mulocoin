"use client";

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useWallet } from "@solana/wallet-adapter-react";
import type { WalletName } from "@solana/wallet-adapter-base";
import {
  createHandoffGuard,
  detectWallets,
  getErrorName,
  getFriendlyError,
  getMobileWalletOpenLinks,
  type MobileWalletLinks,
  type WalletOption,
} from "@/lib/wallet/wallet-service";
import {
  hasRealConnection,
  waitFor,
  type ConnectedAdapterLike,
} from "@/lib/wallet/connect-helpers";
import { useToast } from "@/components/ui/toast";
import { useAppPlatform } from "@/hooks/useAppPlatform";
import { trackFunnelEvent } from "@/lib/ops/track-client";

const WALLETS: Array<{ name: string; url: string }> = [
  { name: "Phantom", url: "https://phantom.app/" },
  { name: "Solflare", url: "https://solflare.com/" },
  { name: "Jupiter", url: "https://jup.ag/" },
];

interface WalletModalProps {
  open: boolean;
  onClose: () => void;
}

/** One connect request at a time, shared by every mounted WalletModal. */
let inFlightConnect: Promise<void> | null = null;

/**
 * Layout effects run synchronously after a render commits, which lets the async
 * connect handler see a freshly selected adapter without a poll of its own.
 * Fall back to useEffect during server rendering to avoid the SSR warning.
 */
const useIsomorphicLayoutEffect =
  typeof window !== "undefined" ? useLayoutEffect : useEffect;

/** Coalesce double-clicks and every modal instance into one wallet request. */
async function withSingleConnect(task: () => Promise<void>): Promise<void> {
  if (inFlightConnect) return inFlightConnect;
  const run = task();
  inFlightConnect = run;
  try {
    await run;
  } finally {
    if (inFlightConnect === run) inFlightConnect = null;
  }
}

/**
 * Shells out to the OS with a real anchor click. A programmatic `location.href`
 * to a custom scheme (phantom://) is swallowed silently by Chromium WebViews,
 * while an actual link click reliably reaches shouldOverrideUrlLoading / the OS
 * intent resolver. `target=_blank` keeps normal browsers from navigating away.
 */
function openExternalUrl(url: string, sameTab = false) {
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.target = sameTab ? "" : "_blank";
  anchor.rel = "noopener noreferrer";
  anchor.style.display = "none";
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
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
    wallet,
  } = useWallet();
  const { notify } = useToast();
  const platform = useAppPlatform();
  const [pendingName, setPendingName] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [appMiss, setAppMiss] = useState<Record<string, boolean>>({});

  // live mirror of the connection state so async handlers can verify that a
  // real wallet session actually materialized instead of trusting a resolved
  // promise from the adapter (which can resolve without a public key).
  const connectedRef = useRef<boolean>(false);
  useIsomorphicLayoutEffect(() => {
    connectedRef.current = Boolean(connected && publicKey);
  }, [connected, publicKey]);

  const connectingRef = useRef<boolean>(false);
  useIsomorphicLayoutEffect(() => {
    connectingRef.current = connecting;
  }, [connecting]);

  const walletRef = useRef<typeof wallet>(null);
  const selectedWalletRef = useRef<string | null>(null);
  useIsomorphicLayoutEffect(() => {
    walletRef.current = wallet;
    selectedWalletRef.current = wallet?.adapter.name ?? null;
  }, [wallet]);

  // wallet-adapter-react's `connect` is a closure bound to the wallet that was
  // SELECTED at render time. Calling it right after `select()` throws
  // WalletNotSelectedError because it still closes over wallet=null. Mirror the
  // latest connect (which is re-created on every render with the current
  // wallet) through a layout-effect ref so a committed selection is usable in
  // the same tick — no poll, no artificial delay.
  const connectRef = useRef<() => Promise<void>>(() => Promise.resolve());
  useIsomorphicLayoutEffect(() => {
    connectRef.current = connect;
  }, [connect]);

  const isMobile =
    platform === "android" || platform === "ios" || platform === "in-app";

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

  // Snapshot the pre-connect state once when the modal opens. A failure before
  // handleConnect() runs is otherwise invisible in diagnostics.
  const modalSnapshotRef = useRef<Record<string, unknown>>({});
  useEffect(() => {
    let storedWallet: string | null = null;
    try {
      storedWallet = window.localStorage.getItem("walletName");
    } catch {
      storedWallet = null;
    }
    modalSnapshotRef.current = {
      connecting,
      connected,
      hasPublicKey: Boolean(publicKey),
      selectedWallet: wallet?.adapter.name ?? null,
      storedWallet,
      detectedWallets: options.map((option) => option.name).join(","),
    };
  }, [connecting, connected, publicKey, wallet, options]);

  useEffect(() => {
    if (!open) return;
    void reportWalletDiagnostics({
      ...modalSnapshotRef.current,
      stage: "modal-open",
      error: null,
    });
  }, [open]);

  // The hardcoded rows keep a stable order and offer install links for the
  // flagship wallets; anything else detected on the device (wallet-standard
  // wallets like Jupiter's extension or in-app browser) is appended so no
  // connected wallet is ever hidden.
  const rows = useMemo(() => {
    const knownNames = new Set(WALLETS.map((wallet) => wallet.name));
    const known = WALLETS.map((wallet) => ({
      name: wallet.name,
      url: wallet.url,
      detected: options.find((option) => option.name === wallet.name) ?? null,
    }));
    const extras = options
      .filter((option) => !knownNames.has(option.name))
      .map((option) => ({
        name: option.name,
        url: option.url || WALLETS[2].url,
        detected: option,
      }));
    return [...known, ...extras];
  }, [options]);

  useEffect(() => {
    if (!open) {
      window.setTimeout(() => {
        setPendingName(null);
        setError(null);
        setAppMiss({});
      }, 0);
    }
  }, [open]);

  const notifiedConnectRef = useRef<boolean>(false);
  useEffect(() => {
    if (open && connected && publicKey && !connecting) {
      if (!notifiedConnectRef.current) {
        notifiedConnectRef.current = true;
        notify({
          title: "Wallet connected",
          variant: "success",
          message: "Your address and balances are now active.",
        });
      }
      onClose();
    }
    if (!connected) {
      notifiedConnectRef.current = false;
    }
  }, [open, connected, publicKey, connecting, notify, onClose]);

  /**
   * Verify a real session landed. The adapter is authoritative and sets
   * `connected` + `publicKey` before `connect()` resolves, so this normally
   * succeeds on the first tick. React state is only a fallback mirror; a
   * resolved promise by itself is never treated as success.
   */
  async function waitForRealConnection(
    adapter: ConnectedAdapterLike | null
  ): Promise<boolean> {
    const ok = await waitFor(
      () =>
        hasRealConnection(adapter) ||
        hasRealConnection(walletRef.current?.adapter) ||
        connectedRef.current,
      10_000,
      10
    );
    if (ok) connectedRef.current = true;
    return ok;
  }

  async function reportWalletDiagnostics(payload: Record<string, unknown>) {
    const body = JSON.stringify(payload);
    let sent = false;
    const send = () => {
      try {
        if (typeof navigator !== "undefined" && typeof navigator.sendBeacon === "function") {
          sent = navigator.sendBeacon(
            "/api/trade/diagnostics",
            new Blob([body], { type: "application/json" })
          );
        }
      } catch {
        sent = false;
      }
      if (!sent && typeof fetch === "function") {
        void fetch("/api/trade/diagnostics", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body,
          keepalive: true,
        }).catch(() => {});
      }
    };
    send();
    // The wallet app/popup steals focus mid-connect and can abort the first
    // attempt; retry shortly after so the payload survives the handoff.
    window.setTimeout(send, 1200);
  }

  if (!open) return null;

  async function handleConnect(option: WalletOption | null, name?: string) {
    const target = option?.name ?? name ?? "wallet";
    await withSingleConnect(async () => {
      setError(null);
      setPendingName(target);
      const base = {
        name: target,
        adapter: target,
        platform,
        isMobile,
        connected,
        hasPublicKey: Boolean(publicKey),
        detected: Boolean(option?.available),
        readyState: option?.readyState ?? null,
        url: typeof window !== "undefined" ? window.location.href : null,
      };
      void reportWalletDiagnostics({ ...base, stage: "connect-start", error: null });

      try {
        // Already connected to this wallet — nothing to do.
        if (connectedRef.current && selectedWalletRef.current === target) {
          void reportWalletDiagnostics({ ...base, stage: "connect-already", error: null });
          return;
        }

        const adapter =
          wallets.find((candidate) => candidate.adapter.name === target)?.adapter ?? null;
        if (!adapter) {
          throw new Error("This wallet is not available on this device.");
        }

        // `connect()` closes over the selected wallet. Select first, then wait
        // only for React to commit that choice so the provider attaches its
        // connect listener. The layout-effect ref makes this a single render,
        // not the old 3-second / 50ms poll.
        if (!hasRealConnection(adapter) && selectedWalletRef.current !== target) {
          select(target as WalletName);
          const adopted = await waitFor(
            () => walletRef.current?.adapter === adapter,
            1_500,
            10
          );
          if (!adopted) {
            void reportWalletDiagnostics({ ...base, stage: "select-timeout", error: null });
            throw new Error("This wallet could not be selected. Please try again.");
          }
        }

        void reportWalletDiagnostics({
          ...base,
          stage: "connect-invoked",
          error: null,
          selectedWallet: selectedWalletRef.current,
          connecting: connectingRef.current,
        });

        // No 5s settle wait and no fixed sleep: the selected adapter is ready
        // the moment React commits, so fire the real wallet request now.
        await connectRef.current();

        if (!(await waitForRealConnection(adapter))) {
          throw new Error(
            "Connection timed out. Unlock your wallet, approve the request, then try again."
          );
        }
        void reportWalletDiagnostics({
          ...base,
          stage: "connect-success",
          error: null,
        });
        trackFunnelEvent("wallet_connect");
      } catch (err) {
        const raw = err instanceof Error ? err.message : String(err);
        const errorName = getErrorName(err);

        // Never report failure if the wallet did establish a real session.
        const targetAdapter =
          wallets.find((candidate) => candidate.adapter.name === target)?.adapter ?? null;
        const reallyConnected =
          connectedRef.current ||
          hasRealConnection(targetAdapter) ||
          hasRealConnection(walletRef.current?.adapter);
        if (reallyConnected) {
          connectedRef.current = true;
          void reportWalletDiagnostics({
            ...base,
            stage: "connect-recovered",
            error: raw,
            errorName,
          });
          trackFunnelEvent("wallet_connect");
          return;
        }

        const friendly = getFriendlyError(err);
        setError(friendly);
        notify({
          title: "Connection failed",
          message: friendly,
          variant: "error",
        });
        void reportWalletDiagnostics({
          ...base,
          stage: "connect-error",
          error: friendly,
          raw,
          errorName,
        });
        trackFunnelEvent("wallet_connect_failed");
      } finally {
        setPendingName(null);
      }
    });
  }

  /**
   * Watch for the wallet app replacing our page (blur/visibility). If nothing
   * takes over within 1.5s it didn't open — surface the fallback link.
   */
  function trackOpenWallet(name: string) {
    setAppMiss((miss) => ({ ...miss, [name]: false }));
    const guard = createHandoffGuard(window, document, 1500);
    void guard.departed.then((opened) => {
      if (!opened) {
        setAppMiss((miss) => ({ ...miss, [name]: true }));
      }
    });
  }

  function openInWallet(name: string, links: MobileWalletLinks) {
    trackOpenWallet(name);
    openExternalUrl(links.scheme, true);
    void reportWalletDiagnostics({
      stage: "wallet-opened",
      name,
      platform,
      isMobile,
      url: typeof window !== "undefined" ? window.location.href : null,
    });
  }

  function performRowAction(
    { name, url }: { name: string; url: string },
    detected: WalletOption | null,
    links: MobileWalletLinks | null
  ) {
    if (detected && detected.available) {
      void handleConnect(detected);
    } else if (links) {
      openInWallet(name, links);
    } else {
      openExternalUrl(url);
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
              Pick a wallet — it opens, and you approve the connection inside it.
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
          {rows.map(({ name, url, detected }) => {
            const links = isMobile
              ? getMobileWalletOpenLinks(
                  name,
                  window.location.href,
                  window.location.origin
                )
              : null;
            const canConnect = Boolean(detected && detected.available);
            return (
              <div
                key={name}
                role="button"
                tabIndex={0}
                aria-label={`Open ${name}`}
                onClick={() =>
                  performRowAction({ name, url }, detected, links)
                }
                onKeyDown={(event) => {
                  if (event.key === "Enter" || event.key === " ") {
                    event.preventDefault();
                    performRowAction({ name, url }, detected, links);
                  }
                }}
                className="flex w-full cursor-pointer select-none items-center gap-3.5 rounded-2xl border border-white/10 bg-white/[0.03] px-4 py-3 transition group hover:border-gold/40 hover:bg-white/[0.06] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold/60"
              >
                <WalletIcon icon={detected?.icon ?? null} name={name} />
                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-2">
                    <span className="text-sm font-bold text-foreground">
                      {name}
                    </span>
                  </span>
                  <span className="block text-[0.68rem] muted-text">
                    {canConnect
                      ? "Detected on this browser"
                      : links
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
                      onClick={(event) => {
                        event.stopPropagation();
                        void handleConnect(detected);
                      }}
                      className="rounded-full bg-gold/10 px-3 py-1 text-[0.62rem] font-bold uppercase tracking-widest text-gold-strong transition enabled:hover:bg-gold/20 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      {pendingName === name ? "Connecting…" : "Connect"}
                    </button>
                  ) : links ? (
                    <>
                      <a
                        href={links.scheme}
                        onClick={(event) => {
                          event.stopPropagation();
                          trackOpenWallet(name);
                        }}
                        className="rounded-full bg-gold/10 px-3 py-1 text-[0.62rem] font-bold uppercase tracking-widest text-gold-strong transition group-hover:bg-gold/20"
                      >
                        Open in wallet
                      </a>
                      {appMiss[name] && (
                        <a
                          href={links.https}
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={(event) => event.stopPropagation()}
                          className="text-[0.62rem] font-semibold uppercase tracking-widest muted-text transition hover:text-foreground"
                        >
                          Didn&apos;t open? Use page ↗
                        </a>
                      )}
                    </>
                  ) : (
                    <a
                      href={url}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={(event) => event.stopPropagation()}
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

        {isMobile && (
          <p className="mt-5 text-center text-[0.68rem] muted-text">
            Opening your wallet app — approve the connection back here.
          </p>
        )}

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