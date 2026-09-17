"use client";

import { useCallback, useEffect, useState } from "react";
import { useWallet } from "@solana/wallet-adapter-react";
import { fetchMuvaCreatorIncome, type MuvaCreatorIncome } from "@/services/muva/income";
import { GlassCard } from "@/components/ui/GlassCard";

interface IncomePanelProps {
  className?: string;
}

export function IncomePanel({ className }: IncomePanelProps) {
  const { connected, publicKey } = useWallet();
  const [income, setIncome] = useState<MuvaCreatorIncome | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!connected || !publicKey) return;
    setLoading(true);
    setError(null);
    const result = await fetchMuvaCreatorIncome(publicKey);
    if (result.status === "ready") {
      setIncome(result);
    } else {
      setIncome(null);
      setError("Creator income is unavailable for this wallet.");
    }
    setLoading(false);
  }, [connected, publicKey]);

  useEffect(() => {
    const timer = setTimeout(() => {
      void load();
    }, 0);
    return () => clearTimeout(timer);
  }, [load]);

  if (!connected || !publicKey) return null;

  const isCreatorOwner = income?.isCreatorOwner === true;

  return (
    <GlassCard className={className}>
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-semibold text-zinc-100">Creator income</h3>
        {loading && <span className="text-xs text-zinc-500">Loading…</span>}
      </div>

      {error && <p className="mt-3 text-xs text-red-400/90">{error}</p>}

      {income && !isCreatorOwner && (
        <p className="mt-3 text-xs text-zinc-500">
          Connected wallet is not the MUVA creator — creator income is
          creator-exclusive.
        </p>
      )}

      {income && isCreatorOwner && (
        <div className="mt-4 space-y-4">
          <div className="rounded-lg border border-emerald-500/20 bg-emerald-500/5 p-3">
            <p className="text-sm font-medium text-emerald-300">
              Creator reserve
            </p>
            <p className="mt-1 text-[11px] text-zinc-400">
              {income.creatorReserve.note}
            </p>
          </div>

          <div>
            <p className="text-[10px] uppercase tracking-wide text-zinc-500">
              On-chain claimable
            </p>
            <div className="mt-2 space-y-2">
              {income.pools.map((pool) => (
                <div
                  key={pool.key}
                  className="rounded-lg border border-zinc-800 bg-zinc-900/40 p-3"
                >
                  <p className="text-sm font-medium text-zinc-100">
                    {pool.label} — {pool.symbol}
                  </p>
                  <p className="mt-0.5 text-[11px] text-zinc-500">
                    {pool.claimableType}
                  </p>
                  <p className="mt-0.5 text-[10px] text-zinc-600">
                    Claim via {pool.claimVia}
                  </p>
                </div>
              ))}
            </div>
          </div>

          {income.referralPrograms.length > 0 && (
            <div>
              <p className="text-[10px] uppercase tracking-wide text-zinc-500">
                Verified referral programs
              </p>
              <div className="mt-2 space-y-2">
                {income.referralPrograms.map((r) => (
                  <a
                    key={r.name}
                    href={r.link}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="block rounded-lg border border-zinc-800 bg-zinc-900/40 p-3 transition-colors hover:border-emerald-500/40"
                  >
                    <p className="text-sm font-medium text-zinc-100">{r.name}</p>
                    <p className="mt-1 text-[11px] text-zinc-400">{r.earn}</p>
                  </a>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </GlassCard>
  );
}
