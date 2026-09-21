"use client";

import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { useWallet } from "@solana/wallet-adapter-react";
import type { DataStatus, WalletState } from "@/types";
import { fetchVerifiedPrices } from "@/lib/solana/balance-service";

const REFRESH_MS = 15_000;

interface WalletSnapshot {
  success: boolean;
  data?: {
    solBalance: number | null;
    muloBalance: number | null;
    muvaBalance: number | null;
    network: "mainnet-beta" | "wrong-network" | "unknown";
  };
}

interface WalletConnectionValue {
  walletState: WalletState;
  refresh: () => void;
}

const WalletConnectionContext = createContext<WalletConnectionValue | null>(null);

/**
 * Single owner of wallet balance state. One poller runs for the whole app,
 * so any number of consumers (header, dashboard cards, trade page, settings)
 * read from the same context instead of each running its own fetch loop.
 */
export function WalletConnectionProvider({ children }: { children: ReactNode }) {
  const { connected, publicKey, wallet, signMessage, signTransaction } = useWallet();
  const [solBalance, setSolBalance] = useState<number | null>(null);
  const [muloBalance, setMuloBalance] = useState<number | null>(null);
  const [muvaBalance, setMuvaBalance] = useState<number | null>(null);
  const [solValueUsd, setSolValueUsd] = useState<number | null>(null);
  const [muloValueUsd, setMuloValueUsd] = useState<number | null>(null);
  const [portfolioValueUsd, setPortfolioValueUsd] = useState<number | null>(null);
  const [network, setNetwork] = useState<WalletState["network"]>("unknown");
  const [balancesStatus, setBalancesStatus] = useState<DataStatus>("loading");
  const [lastUpdated, setLastUpdated] = useState<number | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);

  useEffect(() => {
    let cancelled = false;
    let timer = 0;
    let interval = 0;

    async function sync() {
      if (!connected || !publicKey) {
        setSolBalance(null);
        setMuloBalance(null);
        setMuvaBalance(null);
        setSolValueUsd(null);
        setMuloValueUsd(null);
        setPortfolioValueUsd(null);
        setNetwork("unknown");
        setBalancesStatus("loading");
        setLastUpdated(null);
        return;
      }

      const pk = publicKey.toBase58();
      setBalancesStatus("loading");

      const [snapshotRes, prices] = await Promise.all([
        fetch(`/api/wallet/${pk}`, { cache: "no-store" })
          .then((res) => (res.ok ? (res.json() as Promise<WalletSnapshot>) : null))
          .catch(() => null),
        fetchVerifiedPrices(),
      ]);
      if (cancelled) return;

      const snapshot = snapshotRes?.success ? snapshotRes.data : undefined;
      const sol = snapshot?.solBalance ?? null;
      const mulo = snapshot?.muloBalance ?? null;
      const muva = snapshot?.muvaBalance ?? null;
      const net: WalletState["network"] =
        snapshot?.network === "mainnet-beta" || snapshot?.network === "wrong-network"
          ? snapshot.network
          : "unknown";

      setSolBalance(sol);
      setMuloBalance(mulo);
      setMuvaBalance(muva);
      setNetwork(net);
      setBalancesStatus(sol === null && mulo === null ? "error" : "ready");
      setLastUpdated(Date.now());

      let portfolio: number | null = null;
      let hasValue = false;
      let solValue: number | null = null;
      let muloValue: number | null = null;
      if (sol !== null && prices.solUsd !== null) {
        solValue = sol * prices.solUsd;
        portfolio = (portfolio ?? 0) + solValue;
        hasValue = true;
      }
      if (mulo !== null && prices.muloUsd !== null) {
        muloValue = mulo * prices.muloUsd;
        portfolio = (portfolio ?? 0) + muloValue;
        hasValue = true;
      }
      setSolValueUsd(solValue);
      setMuloValueUsd(muloValue);
      setPortfolioValueUsd(hasValue ? portfolio : null);
    }

    timer = window.setTimeout(() => {
      void sync();
    }, 0);
    interval = window.setInterval(() => {
      void sync();
    }, REFRESH_MS);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      window.clearInterval(interval);
    };
  }, [connected, publicKey, refreshKey]);

  const walletState: WalletState = useMemo(
    () => ({
      connected,
      publicKey: publicKey?.toBase58() ?? null,
      walletName: wallet?.adapter.name ?? null,
      solBalance,
      muloBalance,
      muvaBalance,
      solValueUsd,
      muloValueUsd,
      portfolioValueUsd,
      network,
      balancesStatus,
      capabilities: {
        signMessage: Boolean(signMessage),
        signTransaction: Boolean(signTransaction),
      },
      lastUpdated,
    }),
    [
      connected,
      publicKey,
      wallet,
      solBalance,
      muloBalance,
      muvaBalance,
      solValueUsd,
      muloValueUsd,
      portfolioValueUsd,
      network,
      balancesStatus,
      signMessage,
      signTransaction,
      lastUpdated,
    ]
  );

  const value = useMemo<WalletConnectionValue>(
    () => ({
      walletState,
      refresh: () => setRefreshKey((key) => key + 1),
    }),
    [walletState]
  );

  return (
    <WalletConnectionContext.Provider value={value}>
      {children}
    </WalletConnectionContext.Provider>
  );
}

export function useWalletConnectionContext(): WalletConnectionValue {
  const context = useContext(WalletConnectionContext);
  if (!context) {
    throw new Error(
      "useWalletConnectionContext must be used within WalletConnectionProvider"
    );
  }
  return context;
}