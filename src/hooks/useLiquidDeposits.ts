"use client";

// Shared, deduplicated reader for verified on-chain liquid deposits.
// Both the staking growth card and the liquid-staking panel use this, so the
// wallet's history is fetched once and reused instead of twice per render.

import { useCallback, useEffect, useMemo, useState } from "react";
import { useWallet } from "@solana/wallet-adapter-react";
import type {
  LiquidDeposit,
  LiquidStakingProviderId,
} from "@/lib/liquid-staking/types";

const TTL_MS = 30_000;
type CacheEntry = { at: number; deposits: LiquidDeposit[] };
const cache = new Map<string, CacheEntry>();
const inFlight = new Map<string, Promise<LiquidDeposit[]>>();

async function fetchDeposits(wallet: string, force: boolean): Promise<LiquidDeposit[]> {
  if (!force) {
    const hit = cache.get(wallet);
    if (hit && Date.now() - hit.at < TTL_MS) return hit.deposits;
    const pending = inFlight.get(wallet);
    if (pending) return pending;
  }

  const promise = (async () => {
    const res = await fetch(
      `/api/liquid-staking/deposits?wallet=${wallet}${force ? "&refresh=1" : ""}`,
      force ? { cache: "no-store" } : undefined
    );
    const json = await res.json();
    if (!res.ok || !json?.success) {
      throw new Error(json?.error ?? "Deposit history unavailable.");
    }
    const deposits: LiquidDeposit[] = Array.isArray(json?.data?.deposits)
      ? (json.data.deposits as LiquidDeposit[])
      : [];
    cache.set(wallet, { at: Date.now(), deposits });
    return deposits;
  })();

  inFlight.set(wallet, promise);
  try {
    return await promise;
  } finally {
    inFlight.delete(wallet);
  }
}

export interface UseLiquidDepositsResult {
  deposits: LiquidDeposit[];
  byProvider: Record<LiquidStakingProviderId, LiquidDeposit[]>;
  loading: boolean;
  error: string | null;
  refresh: () => void;
}

export function useLiquidDeposits(
  options: { enabled?: boolean } = {}
): UseLiquidDepositsResult {
  const { connected, publicKey } = useWallet();
  const wallet = connected && publicKey ? publicKey.toBase58() : null;
  const enabled = options.enabled ?? true;
  const [deposits, setDeposits] = useState<LiquidDeposit[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [nonce, setNonce] = useState(0);

  useEffect(() => {
    let cancelled = false;
    if (!enabled || !wallet) {
      const t = setTimeout(() => {
        if (cancelled) return;
        setDeposits([]);
        setLoading(false);
        setError(null);
      }, 0);
      return () => {
        cancelled = true;
        clearTimeout(t);
      };
    }

    const t = setTimeout(() => {
      void (async () => {
        setLoading(true);
        try {
          const rows = await fetchDeposits(wallet, nonce > 0);
          if (cancelled) return;
          setDeposits(rows);
          setError(null);
        } catch (err) {
          if (cancelled) return;
          setDeposits([]);
          setError(err instanceof Error ? err.message : "Deposit history unavailable.");
        } finally {
          if (!cancelled) setLoading(false);
        }
      })();
    }, 0);

    return () => {
      cancelled = true;
      clearTimeout(t);
    };
  }, [wallet, enabled, nonce]);

  const byProvider = useMemo(() => {
    const groups: Record<LiquidStakingProviderId, LiquidDeposit[]> = {
      marinade: [],
      jito: [],
    };
    for (const deposit of deposits) {
      if (groups[deposit.provider]) groups[deposit.provider].push(deposit);
    }
    return groups;
  }, [deposits]);

  const refresh = useCallback(() => {
    if (wallet) cache.delete(wallet);
    setNonce((n) => n + 1);
  }, [wallet]);

  return { deposits, byProvider, loading, error, refresh };
}
