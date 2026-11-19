"use client";

import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { useWallet } from "@solana/wallet-adapter-react";
import type { WalletState } from "@/types";
import { usePrices, usdFromMulo, usdFromSol } from "@/context/prices/PriceProvider";
import {
  applyBalanceFetch,
  INITIAL_BALANCE_STATE,
  isCurrentWallet,
  statusDuringFetch,
  type BalanceFetchResult,
  type BalanceState,
  type WalletBalanceSnapshot,
} from "./balance-state";

const REFRESH_MS = 15_000;
// A hung request used to leave "Loading balance..." on screen indefinitely.
const FETCH_TIMEOUT_MS = 15_000;

interface WalletSnapshot {
  success: boolean;
  data?: {
    solBalance: number | null;
    liquidStakedSol?: number | null;
    totalSol?: number | null;
    marinadeStakedSol?: number | null;
    jitoStakedSol?: number | null;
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
  const { prices } = usePrices();
  const [balanceState, setBalanceState] = useState<BalanceState>(INITIAL_BALANCE_STATE);
  const [refreshKey, setRefreshKey] = useState(0);
  const stateRef = useRef<BalanceState>(INITIAL_BALANCE_STATE);

  const pk = connected && publicKey ? publicKey.toBase58() : null;

  // Balances belong to one wallet. A previous wallet's reading is never shown.
  const data = isCurrentWallet(balanceState, pk) ? balanceState.data : null;
  const solBalance = data?.solBalance ?? null;
  const liquidStakedSol = data?.liquidStakedSol ?? null;
  const totalSol = data?.totalSol ?? null;
  const marinadeStakedSol = data?.marinadeStakedSol ?? null;
  const jitoStakedSol = data?.jitoStakedSol ?? null;
  const muloBalance = data?.muloBalance ?? null;
  const muvaBalance = data?.muvaBalance ?? null;
  const network = data?.network ?? "unknown";
  const lastUpdated = data?.updatedAt ?? null;

  // USD values are derived, never stored inside the fetch effect. PriceProvider
  // replaces `prices` every 30s; putting it in that effect's dependencies made
  // each price tick re-fetch balances and flash "Loading balance...".
  const solValueUsd = useMemo(
    () => usdFromSol(solBalance, prices.solUsd),
    [solBalance, prices.solUsd]
  );
  const liquidStakedValueUsd = useMemo(
    () => usdFromSol(liquidStakedSol, prices.solUsd),
    [liquidStakedSol, prices.solUsd]
  );
  const muloValueUsd = useMemo(
    () => usdFromMulo(muloBalance, prices.muloUsd),
    [muloBalance, prices.muloUsd]
  );
  const portfolioValueUsd = useMemo(() => {
    const values = [solValueUsd, liquidStakedValueUsd, muloValueUsd].filter(
      (v): v is number => v !== null
    );
    return values.length > 0 ? values.reduce((sum, v) => sum + v, 0) : null;
  }, [solValueUsd, liquidStakedValueUsd, muloValueUsd]);

  useEffect(() => {
    let cancelled = false;
    let timer = 0;
    let interval = 0;
    let controller: AbortController | null = null;

    function commit(next: BalanceState) {
      if (cancelled) return;
      stateRef.current = next;
      setBalanceState(next);
    }

    async function sync() {
      if (!pk) {
        commit(INITIAL_BALANCE_STATE);
        return;
      }

      // Only a brand-new wallet shows a spinner. A background refresh keeps the
      // last good reading on screen until the new data arrives.
      if (!isCurrentWallet(stateRef.current, pk)) {
        commit({ data: null, status: "loading" });
      }

      const myController = new AbortController();
      controller = myController;
      const timeoutId = window.setTimeout(() => myController.abort(), FETCH_TIMEOUT_MS);

      let result: BalanceFetchResult = { ok: false };
      try {
        const res = await fetch(`/api/wallet/${pk}`, {
          cache: "no-store",
          signal: myController.signal,
        });
        if (res.ok) {
          const json = (await res.json()) as WalletSnapshot;
          if (json?.success && json.data) {
            const snapshot: WalletBalanceSnapshot = {
              solBalance: json.data.solBalance ?? null,
              liquidStakedSol: json.data.liquidStakedSol ?? null,
              totalSol: json.data.totalSol ?? null,
              marinadeStakedSol: json.data.marinadeStakedSol ?? null,
              jitoStakedSol: json.data.jitoStakedSol ?? null,
              muloBalance: json.data.muloBalance ?? null,
              muvaBalance: json.data.muvaBalance ?? null,
              network:
                json.data.network === "mainnet-beta" || json.data.network === "wrong-network"
                  ? json.data.network
                  : "unknown",
            };
            result = { ok: true, snapshot };
          }
        }
      } catch {
        // Timeout, abort or network failure — handled as a transient miss below.
      } finally {
        window.clearTimeout(timeoutId);
      }

      // A newer sync (or a different wallet) owns the state now.
      if (cancelled || controller !== myController) return;
      commit(applyBalanceFetch(stateRef.current, pk, result));
    }

    timer = window.setTimeout(() => {
      void sync();
    }, 0);
    interval = window.setInterval(() => {
      void sync();
    }, REFRESH_MS);

    return () => {
      cancelled = true;
      controller?.abort();
      window.clearTimeout(timer);
      window.clearInterval(interval);
    };
  }, [pk, refreshKey]);

  const balancesStatus = statusDuringFetch(balanceState, pk);

  const walletState: WalletState = useMemo(
    () => ({
      connected,
      publicKey: pk,
      walletName: wallet?.adapter.name ?? null,
      solBalance,
      liquidStakedSol,
      totalSol,
      marinadeStakedSol,
      jitoStakedSol,
      muloBalance,
      muvaBalance,
      solValueUsd,
      liquidStakedValueUsd,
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
      pk,
      wallet,
      solBalance,
      liquidStakedSol,
      totalSol,
      marinadeStakedSol,
      jitoStakedSol,
      muloBalance,
      muvaBalance,
      solValueUsd,
      liquidStakedValueUsd,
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
