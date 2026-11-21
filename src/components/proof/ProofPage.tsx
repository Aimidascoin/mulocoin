"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { GlassCard } from "@/components/ui/GlassCard";
import { GrowthChart } from "@/components/staking/GrowthChart";
import { buildInceptionGrowth, formatDateDMY, narrateGrowth } from "@/lib/staking/inception-growth";
import { resolveProofAvailability } from "@/lib/staking/proof-availability";
import { buildExplorerUrl } from "@/lib/wallet/wallet-service";
import { formatNumber, shortenAddress } from "@/lib/formatting";
import { getLiquidStakingRevenueConfig } from "@/lib/liquid-staking/revenue-config";
import type { LiquidDeposit, LiquidStakingProviderId } from "@/lib/liquid-staking/types";

interface PositionRow {
  provider: LiquidStakingProviderId;
  tokenSymbol: string;
  tokenBalance: number;
  solEquivalent: number;
}

interface WalletSnapshot {
  solBalance: number | null;
  marinadeStakedSol: number | null;
  jitoStakedSol: number | null;
  liquidStakedSol: number | null;
  totalSol: number | null;
}

/**
 * A public, read-only proof view. Every number comes from the wallet's own
 * signed transactions or a live on-chain balance read. There are no saved
 * baselines, no snapshots and no projections here.
 */
export function ProofPage({ wallet }: { wallet: string }) {
  const [deposits, setDeposits] = useState<LiquidDeposit[]>([]);
  const [positions, setPositions] = useState<PositionRow[]>([]);
  const [snapshot, setSnapshot] = useState<WalletSnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [depositsUnavailable, setDepositsUnavailable] = useState(false);
  const [positionsIncomplete, setPositionsIncomplete] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    // Clear last round's flags before retrying so a recovered read cannot keep
    // showing an old "unavailable" state.
    setDepositsUnavailable(false);
    setPositionsIncomplete(false);
    try {
      const [depositsRes, marinadeRes, jitoRes, walletRes] = await Promise.all([
        fetch(`/api/liquid-staking/deposits?wallet=${wallet}&refresh=1`, { cache: "no-store" }),
        fetch(
          `/api/liquid-staking/position?wallet=${wallet}&network=mainnet-beta&provider=marinade`,
          { cache: "no-store" }
        ),
        fetch(
          `/api/liquid-staking/position?wallet=${wallet}&network=mainnet-beta&provider=jito`,
          { cache: "no-store" }
        ),
        fetch(`/api/wallet/${wallet}`, { cache: "no-store" }),
      ]);
      const [depositsJson, marinadeJson, jitoJson, walletJson] = await Promise.all([
        depositsRes.json(),
        marinadeRes.json(),
        jitoRes.json(),
        walletRes.json(),
      ]);
      // A failed deposit read is "unavailable", never an empty verified history.
      const depositsOk = Boolean(depositsJson?.success);
      setDepositsUnavailable(!depositsOk);
      setDeposits(
        depositsOk && Array.isArray(depositsJson.data?.deposits)
          ? depositsJson.data.deposits
          : []
      );

      // Each provider read is independent. A failed one is absent from `rows`
      // (never a zero balance), and is remembered so the UI says "unavailable".
      const rows: PositionRow[] = [];
      const sources = [
        ["marinade", "mSOL", marinadeJson],
        ["jito", "JitoSOL", jitoJson],
      ] as const;
      for (const [provider, fallbackSymbol, json] of sources) {
        if (!json?.success || !json.data) continue;
        rows.push({
          provider,
          tokenSymbol: json.data.tokenSymbol ?? fallbackSymbol,
          tokenBalance: Number(json.data.tokenBalance) || 0,
          solEquivalent: Number(json.data.solEquivalent) || 0,
        });
      }
      setPositions(rows);
      setPositionsIncomplete(rows.length < sources.length);
      setSnapshot(walletJson?.success ? walletJson.data : null);
    } catch (e) {
      // A transport/parse failure means nothing from this round can be trusted.
      setError(e instanceof Error ? e.message : String(e));
      setDepositsUnavailable(true);
      setPositionsIncomplete(true);
    } finally {
      setLoading(false);
    }
  }, [wallet]);

  useEffect(() => {
    // Defer the first read so React does not see a synchronous setState in the
    // effect body (the same pattern used by the staking panel's live loaders).
    const t = setTimeout(() => void load(), 0);
    return () => clearTimeout(t);
  }, [load]);

  // A failed read is "unknown", never zero. This pure guard is unit-tested so
  // the proof page cannot show a fabricated balance or a fake zero baseline.
  const { currentSol, liveUnavailable, historyUnavailable } =
    resolveProofAvailability({
      depositsOk: !depositsUnavailable,
      errorPresent: error !== null,
      positions,
      expectedPositions: 2,
      snapshot,
    });
  const depositedSol = deposits.reduce((sum, d) => sum + d.depositedSol, 0);
  const firstDepositMs = deposits.length
    ? Math.min(...deposits.map((d) => d.blockTimeMs))
    : null;
  const growth = useMemo(
    () =>
      buildInceptionGrowth({
        deposits: deposits.map((d) => ({
          blockTimeMs: d.blockTimeMs,
          depositedSol: d.depositedSol,
        })),
        basis: null,
        snapshots: [],
        currentSol: currentSol ?? 0,
      }),
    [deposits, currentSol]
  );
  const narrative = useMemo(
    () =>
      historyUnavailable || liveUnavailable
        ? ["Live data is temporarily unavailable, so growth cannot be measured. Refresh to retry — nothing is estimated or substituted."]
        : narrateGrowth("This wallet", growth),
    [growth, historyUnavailable, liveUnavailable]
  );
  const revenue = getLiquidStakingRevenueConfig();

  return (
    <div className="space-y-10 md:space-y-14">
      <section className="text-center max-w-3xl mx-auto">
        <p className="text-[0.65rem] font-bold uppercase tracking-[0.35em] text-gold-strong">
          Proof · real on-chain data
        </p>
        <h1 className="mt-5 text-4xl md:text-5xl font-black leading-tight text-white">
          Verified growth, not projections
        </h1>
        <p className="mt-4 text-sm md:text-base muted-text leading-relaxed max-w-2xl mx-auto">
          This page reads one real Solana wallet. Deposits come from its own signed
          transactions; the current value comes from a live balance read. Every
          number links back to the chain.
        </p>
        <div className="mt-5 flex flex-wrap items-center justify-center gap-2 text-xs">
          <a
            href={buildExplorerUrl("address", wallet)}
            target="_blank"
            rel="noreferrer noopener"
            className="font-mono rounded-full border border-gold/30 bg-gold/5 px-4 py-2 text-gold-strong hover:bg-gold/10"
            title={wallet}
          >
            {shortenAddress(wallet)} ↗
          </a>
          <button
            type="button"
            onClick={() => void load()}
            disabled={loading}
            className="rounded-full border border-white/15 px-4 py-2 text-foreground/80 hover:bg-white/5 disabled:opacity-50"
          >
            {loading ? "Reading chain…" : "Refresh live data"}
          </button>
        </div>
      </section>

      {error && (
        <GlassCard className="border-rose-400/30 text-sm text-rose-200">
          Live data could not be read: {error}. Nothing here is estimated or
          substituted — try again in a moment.
        </GlassCard>
      )}

      <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {[
          {
            label: "Real deposits",
            value: historyUnavailable ? "Unavailable" : `${formatNumber(depositedSol, 6)} SOL`,
          },
          {
            label: "Live staked value",
            value: liveUnavailable ? "Unavailable" : `${formatNumber(currentSol ?? 0, 6)} SOL`,
          },
          {
            label: "Inception growth",
            value:
              growth.measurable && !historyUnavailable && !liveUnavailable
                ? `${growth.growthPct >= 0 ? "+" : ""}${growth.growthPct.toFixed(4)}%`
                : "—",
          },
          {
            label: "First deposit",
            value: firstDepositMs ? formatDateDMY(firstDepositMs) : "—",
          },
        ].map((stat) => (
          <div key={stat.label} className="glass-card p-4">
            <p className="text-[0.62rem] font-bold uppercase tracking-[0.2em] muted-text">
              {stat.label}
            </p>
            <p className="mt-2 text-lg font-semibold tabular-nums text-foreground">
              {stat.value}
            </p>
          </div>
        ))}
      </section>

      <GlassCard className="space-y-3">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <h2 className="text-lg md:text-xl font-bold text-foreground">Growth from real deposits</h2>
          <p className="text-[0.65rem] muted-text">DD/MM/YYYY · % change · no projections</p>
        </div>
        <GrowthChart
          label="Staked SOL"
          growth={growth}
          emptyLabel={
            historyUnavailable
              ? "History unavailable — refresh to retry"
              : liveUnavailable
                ? "Live value unavailable — refresh to retry"
                : "No verified deposit yet"
          }
          emptySuffix={historyUnavailable || liveUnavailable ? "" : undefined}
        />
        <div className="space-y-1">
          {narrative.map((line) => (
            <p key={line} className="text-[0.85rem] muted-text leading-relaxed">
              {line}
            </p>
          ))}
        </div>
        <p className="text-[0.65rem] muted-text italic">
          Baseline = the sum of verified on-chain deposits. Live point = the
          current SOL value of the wallet&apos;s mSOL and JitoSOL. No saved cost
          basis, no invented snapshots, no APY.
        </p>
      </GlassCard>

      <section className="space-y-3">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <h2 className="text-lg md:text-xl font-bold text-foreground">Verified deposits</h2>
          <p className="text-[0.65rem] muted-text">
            Reconstructed from signed transactions, never from a client amount
          </p>
        </div>
        <GlassCard className="overflow-x-auto">
          {deposits.length === 0 ? (
            <p className="text-sm muted-text">
              {loading
                ? "Reading deposit history…"
                : historyUnavailable
                  ? "Deposit history temporarily unavailable — refresh to retry. No balance is assumed."
                  : "No verified liquid-staking deposits found for this wallet."}
            </p>
          ) : (
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="text-[0.62rem] uppercase tracking-wider muted-text">
                  <th className="py-2 pr-3">Date</th>
                  <th className="py-2 pr-3">Provider</th>
                  <th className="py-2 pr-3 text-right">SOL deposited</th>
                  <th className="py-2 pr-3 text-right">Tokens received</th>
                  <th className="py-2">Transaction</th>
                </tr>
              </thead>
              <tbody>
                {deposits.map((d) => (
                  <tr key={d.signature} className="border-t border-white/10 tabular-nums">
                    <td className="py-2 pr-3 text-foreground/80">{formatDateDMY(d.blockTimeMs)}</td>
                    <td className="py-2 pr-3 text-foreground/80">{d.provider === "jito" ? "JitoSOL" : "mSOL"}</td>
                    <td className="py-2 pr-3 text-right text-foreground">{formatNumber(d.depositedSol, 6)}</td>
                    <td className="py-2 pr-3 text-right text-foreground">
                      {formatNumber(d.tokensReceived, 6)} {d.provider === "jito" ? "JitoSOL" : "mSOL"}
                    </td>
                    <td className="py-2">
                      <a
                        href={buildExplorerUrl("transaction", d.signature)}
                        target="_blank"
                        rel="noreferrer noopener"
                        className="font-mono text-gold-strong hover:underline"
                        title={d.signature}
                      >
                        {shortenAddress(d.signature)} ↗
                      </a>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </GlassCard>
      </section>

      <section className="space-y-3">
        <h2 className="text-lg md:text-xl font-bold text-foreground">Live positions</h2>
        <div className="grid gap-3 md:grid-cols-2">
          {positions.length === 0 ? (
            <GlassCard className="text-sm muted-text">
              {loading
                ? "Reading live balances…"
                : positionsIncomplete || liveUnavailable
                  ? "Live position data is temporarily unavailable — refresh to retry. No balance is assumed."
                  : "No liquid-staking position found."}
            </GlassCard>
          ) : (
            positions.map((p) => (
              <GlassCard key={p.provider} className="space-y-2">
                <p className="text-[0.65rem] font-bold uppercase tracking-[0.2em] text-gold-strong">
                  {p.provider === "jito" ? "Jito" : "Marinade"}
                </p>
                <div className="flex justify-between text-xs">
                  <span className="muted-text">Token balance</span>
                  <span className="font-semibold tabular-nums text-foreground">
                    {formatNumber(p.tokenBalance, 6)} {p.tokenSymbol}
                  </span>
                </div>
                <div className="flex justify-between text-xs">
                  <span className="muted-text">SOL equivalent</span>
                  <span className="font-semibold tabular-nums text-foreground">
                    {formatNumber(p.solEquivalent, 6)} SOL
                  </span>
                </div>
              </GlassCard>
            ))
          )}
        </div>
        {positionsIncomplete && positions.length > 0 && (
          <p className="text-xs text-amber-300/80">
            One provider read failed. The live value above uses the complete wallet
            snapshot when available; otherwise it is shown as unavailable.
          </p>
        )}
      </section>

      <section className="space-y-2 rounded-2xl border border-gold/30 bg-gold/[0.05] px-6 md:px-10 py-8">
        <p className="text-[0.65rem] font-bold uppercase tracking-[0.3em] text-gold-strong">
          Our differentiator
        </p>
        <h2 className="text-xl md:text-2xl font-bold text-foreground">
          No custody. No projections. Real data.
        </h2>
        <p className="text-[0.85rem] muted-text leading-relaxed max-w-3xl">
          MuloCoin never holds your SOL — your wallet signs every deposit and
          withdrawal. This page publishes only amounts reconstructed from signed
          transactions and live balances. It does not show APY, projected gains,
          or a screenshot of someone else&apos;s return.
        </p>
        <p className="text-[0.8rem] muted-text leading-relaxed max-w-3xl">
          The disclosed deposit fee is {revenue.feePct}% by default (never on
          withdrawal). If a friend referred a deposit, 25% of that same fee is
          paid directly to their wallet inside the deposit transaction and is
          publicly visible in its memo — we never hold or pay it later.
        </p>
        <div className="flex flex-wrap gap-2 pt-2">
          <Link
            href="/staking"
            className="rounded-full border border-gold/30 bg-gold/10 px-4 py-2 text-xs font-semibold text-gold-strong hover:bg-gold/20"
          >
            Stake with your own wallet →
          </Link>
          <Link
            href="/learn/how-to-stake-sol"
            className="rounded-full border border-white/15 px-4 py-2 text-xs font-semibold text-foreground/80 hover:bg-white/5"
          >
            Read the staking guide
          </Link>
        </div>
      </section>
    </div>
  );
}
