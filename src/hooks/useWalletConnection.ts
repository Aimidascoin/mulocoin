"use client";

import { useWallet } from "@solana/wallet-adapter-react";
import { useEffect, useMemo, useState } from "react";
import type { DataStatus, WalletState } from "@/types";
import {
  fetchVerifiedPrices,
  type VerifiedPrices,
} from "@/lib/solana/balance-service";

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

export function useWalletConnection() {
  const { connected, publicKey, wallet, disconnect, signMessage, signTransaction } =
    useWallet();
  const [solBalance, setSolBalance] = useState<number | null>(null);
  const [muloBalance, setMuloBalance] = useState<number | null>(null);
  const [muvaBalance, setMuvaBalance] = useState<number | null>(null);
  const [portfolioValueUsd, setPortfolioValueUsd] = useState<number | null>(null);
  const [network, setNetwork] = useState<WalletState["network"]>("unknown");
  const [balancesStatus, setBalancesStatus] =
    useState<DataStatus>("loading");
  const [lastUpdated, setLastUpdated] = useState<number | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);

  useEffect(() => {
    let cancelled = false;

    async function sync() {
      if (!connected || !publicKey) {
        setSolBalance(null);
        setMuloBalance(null);
        setMuvaBalance(null);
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
        fetchVerifiedPrices() as Promise<VerifiedPrices>,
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
      if (sol !== null && prices.solUsd !== null) {
        portfolio = (portfolio ?? 0) + sol * prices.solUsd;
        hasValue = true;
      }
      if (mulo !== null && prices.muloUsd !== null) {
        portfolio = (portfolio ?? 0) + mulo * prices.muloUsd;
        hasValue = true;
      }
      setPortfolioValueUsd(hasValue ? portfolio : null);
    }

    const timer = setTimeout(() => {
      void sync();
    }, 0);
    const id = setInterval(() => {
      void sync();
    }, REFRESH_MS);
    return () => {
      cancelled = true;
      clearTimeout(timer);
      clearInterval(id);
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
      portfolioValueUsd,
      network,
      balancesStatus,
      signMessage,
      signTransaction,
      lastUpdated,
    ]
  );

  return { walletState, disconnect, refresh: () => setRefreshKey((k) => k + 1) };
}