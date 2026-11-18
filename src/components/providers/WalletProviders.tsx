"use client";

import { useEffect, useMemo, type ReactNode } from "react";
import {
  ConnectionProvider,
  WalletProvider,
  useWallet,
} from "@solana/wallet-adapter-react";
import { PhantomWalletAdapter } from "@solana/wallet-adapter-phantom";
import { SolflareWalletAdapter } from "@solana/wallet-adapter-solflare";
import { useStandardWalletAdapters } from "@solana/wallet-standard-wallet-adapter-react";
import { RPC_URL } from "@/lib/constants";
import { getErrorName, getFriendlyError } from "@/lib/wallet/wallet-service";
import { WalletConnectionProvider } from "@/context/wallet/WalletConnectionProvider";
import { PriceProvider } from "@/context/prices/PriceProvider";

function WalletStateReporter() {
  const { connected, publicKey, wallet, connecting } = useWallet();

  useEffect(() => {
    void fetch("/api/trade/diagnostics", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        stage: connected ? "state-connected" : "state-disconnected",
        connected,
        hasPublicKey: Boolean(publicKey),
        adapter: wallet?.adapter.name ?? null,
        adapterReady: wallet?.adapter.readyState ?? null,
        connecting,
        url: typeof window !== "undefined" ? window.location.href : null,
      }),
      keepalive: true,
    }).catch(() => {
      // reporting must never break the app
    });
  }, [connected, publicKey, wallet, connecting]);

  return null;
}

export function WalletProviders({ children }: { children: ReactNode }) {
  const endpoint = useMemo(() => RPC_URL, []);

  const wallets = useStandardWalletAdapters(
    useMemo(() => [new PhantomWalletAdapter(), new SolflareWalletAdapter()], [])
  );

  return (
    <ConnectionProvider endpoint={endpoint}>
      <WalletProvider
        wallets={wallets}
        // No background wallet request. autoConnect can open a wallet prompt on
        // page load that rejects after ~2s before the user clicks Connect,
        // which surfaces as "wallet connection failed" in the wallet UI.
        autoConnect={false}
        onError={(error, adapter) => {
          console.error("Wallet adapter error:", error);
          void fetch("/api/trade/diagnostics", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              stage: "adapter-error",
              adapter: adapter?.name ?? null,
              errorName: getErrorName(error),
              error: getFriendlyError(error),
              raw: error instanceof Error ? error.message : String(error),
              url: typeof window !== "undefined" ? window.location.href : null,
            }),
            keepalive: true,
          }).catch(() => {
            // reporting must never break the wallet adapter
          });
        }}
      >
        <WalletStateReporter />
        <PriceProvider>
          <WalletConnectionProvider>{children}</WalletConnectionProvider>
        </PriceProvider>
      </WalletProvider>
    </ConnectionProvider>
  );
}