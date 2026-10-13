"use client";

import { useEffect, useMemo } from "react";
import { StatCard } from "@/components/ui/StatCard";
import { GlassCard } from "@/components/ui/GlassCard";
import { CheckIcon } from "@/components/ui/icons";
import { MuvaTradePanel } from "@/components/muva/MuvaTradePanel";
import { IncomePanel } from "@/components/muva/IncomePanel";
import { useMuvaMarket } from "@/hooks/useMuvaMarket";
import { MUVA } from "@/lib/muva";
import {
  formatCompact,
  formatNumber,
  formatSol,
  formatUsd,
  shortenAddress,
} from "@/lib/formatting";

const SOLSCAN_TOKEN = `https://solscan.io/token/${MUVA.mint}`;
const SOLSCAN_POOL = `https://solscan.io/account/${MUVA.pool}`;
const SOLSCAN_BASE_VAULT = `https://solscan.io/account/${MUVA.baseVault}`;
const SOLSCAN_QUOTE_VAULT = `https://solscan.io/account/${MUVA.quoteVault}`;

export function MuvaPageClient() {
  const { data, loading } = useMuvaMarket();
  const p = data.pool;
  const curveComplete = p.enabled && p.curveComplete;

  useEffect(() => {
    function scrollToTrade() {
      if (window.location.hash === "#muva-trade") {
        document
          .getElementById("muva-trade")
          ?.scrollIntoView({ behavior: "smooth", block: "start" });
      }
    }
    scrollToTrade();
    window.addEventListener("hashchange", scrollToTrade);
    return () => window.removeEventListener("hashchange", scrollToTrade);
  }, []);

  const priceSol = useMemo(
    () => (p.priceSol && p.priceSol > 0 ? p.priceSol : null),
    [p.priceSol]
  );

  return (
    <div className="space-y-12 md:space-y-16">
      <section className="text-center max-w-3xl mx-auto">
        <p className="text-[0.65rem] font-bold uppercase tracking-[0.35em] text-gold-strong">
          Game 2 · Meteora DBC · Live
        </p>
        <h1 className="mt-5 text-4xl md:text-5xl font-black leading-tight gold-gradient-text">
          MULO VAULT
        </h1>
        <p className="mt-3 text-sm font-bold uppercase tracking-[0.35em] text-foreground/70">
          ${MUVA.symbol} · Treasury &amp; Ecosystem Token
        </p>
        <p className="mt-4 text-sm md:text-base muted-text leading-relaxed max-w-2xl mx-auto">
          Mulo Vault (MUVA) is MuloCoin&apos;s treasury and ecosystem token,
          launched through Meteora DBC with a fixed 1 billion token supply.
          MUVA trades on a dynamic bonding curve with automatic DAMM migration
          at the configured market-cap threshold.
        </p>
      </section>

      <section className="grid grid-cols-2 md:grid-cols-3 gap-4">
        <StatCard
          label={`Price (SOL)`}
          value={priceSol !== null ? formatSol(priceSol, { compact: true }) : "--"}
          sub={p.enabled ? "Meteora DBC" : "Loading pool…"}
          accent
        />
        <StatCard
          label="Price (USD)"
          value={p.priceUsd !== null ? formatUsd(p.priceUsd) : "--"}
        />
        <StatCard
          label="Market Cap"
          value={
            p.marketCapUsd !== null
              ? formatUsd(p.marketCapUsd, { compact: true })
              : p.marketCapSol > 0
                ? `${formatCompact(p.marketCapSol)} SOL`
                : "--"
          }
          sub={
            p.marketCapSol > 0
              ? `${formatCompact(p.marketCapSol)} SOL`
              : undefined
          }
        />
        <StatCard
          label="Liquidity"
          value={
            p.liquidityUsd !== null
              ? formatUsd(p.liquidityUsd, { compact: true })
              : p.liquiditySol > 0
                ? `${formatCompact(p.liquiditySol)} SOL`
                : "--"
          }
          sub={
            p.liquiditySol > 0
              ? `${formatCompact(p.liquiditySol)} SOL · locked`
              : undefined
          }
        />
        <StatCard
          label="In-Curve MUVA"
          value={formatCompact(p.baseReserve)}
          sub={`${formatCompact(MUVA.totalSupply)} total supply`}
        />
        <StatCard
          label="Migration Progress"
          value={curveComplete ? "Complete" : `${formatNumber(p.progressPct, 1)}%`}
          sub={
            curveComplete
              ? "Bonding curve filled"
              : p.migrationThresholdSol !== null
                ? `${formatSol(p.migrationThresholdSol, { compact: true })} to migrate`
                : "Curve → DAMM"
          }
          accent
        />
      </section>

      <section>
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-xs font-bold uppercase tracking-widest muted-text">
            Curve → DAMM Migration
          </h2>
          <span className="text-xs gold-text font-bold tabular-nums">
            {curveComplete ? "100%" : `${formatNumber(p.progressPct, 1)}%`}
          </span>
        </div>
        <div className="h-3 w-full rounded-full bg-white/10 overflow-hidden">
          <div
            className="h-full rounded-full bg-gradient-to-r from-gold/70 to-gold transition-all duration-700"
            style={{ width: `${Math.max(curveComplete ? 100 : 0.5, p.progressPct)}%` }}
          />
        </div>
        <p className="mt-2 text-xs muted-text">
          {curveComplete ? (
            <>
              MUVA&apos;s bonding curve reached the 10 SOL migration threshold at
              launch and the pool has already migrated to Meteora DAMM. Curve
              trading on this contract is complete — the remaining reserves are
              migration leftovers and no live market currently backs MUVA.
            </>
          ) : (
            <>
              When the pool reserves reach{" "}
              {p.migrationThresholdSol !== null
                ? formatSol(p.migrationThresholdSol, { compact: true })
                : "the migration threshold"}
              , the curve migrates to Meteora DAMM v2 with the LP permanently
              locked.
            </>
          )}
        </p>
      </section>

      <section
        id="muva-trade"
        className="grid gap-6 lg:grid-cols-2 scroll-mt-24"
      >
        <MuvaTradePanel curveComplete={loading ? null : curveComplete} />
        <IncomePanel className="mt-4" />

        <div className="space-y-4">
          <GlassCard>
            <h3 className="text-sm font-bold uppercase tracking-widest gold-text mb-4">
              Pool Details
            </h3>
            <dl className="space-y-2 text-sm">
              <PoolRow label="Mint" value={MUVA.mint} href={SOLSCAN_TOKEN} />
              <PoolRow label="Pool" value={MUVA.pool} href={SOLSCAN_POOL} />
              <PoolRow label="Config" value={MUVA.config} href={SOLSCAN_POOL} />
              <PoolRow label="Base vault" value={MUVA.baseVault} href={SOLSCAN_BASE_VAULT} />
              <PoolRow label="Quote vault" value={MUVA.quoteVault} href={SOLSCAN_QUOTE_VAULT} />
              <PoolRow label="Creator" value={MUVA.creator} href={`https://solscan.io/account/${MUVA.creator}`} />
            </dl>
          </GlassCard>

          {curveComplete ? (
            <GlassCard>
              <h3 className="text-sm font-bold uppercase tracking-widest gold-text mb-3">
                MUVA market status
              </h3>
              <dl className="space-y-3 text-sm">
                <StatusRow
                  done
                  label="Bonding curve"
                  value="Completed"
                />
                <StatusRow
                  done
                  label="DAMM migration"
                  value="Completed"
                />
                <StatusRow
                  label="Live liquidity"
                  value="None found on-chain"
                />
                <StatusRow
                  label="Reserves remaining"
                  value={`${formatNumber(p.quoteReserve, 6)} SOL · ${formatCompact(p.baseReserve)} MUVA`}
                />
              </dl>
              <p className="mt-4 text-xs muted-text leading-relaxed">
                The pool migrated with no live market behind it. Trading on this
                listing stays closed until MUVA liquidity is re-established; the
                reserves above remain on-chain untouched.
              </p>
            </GlassCard>
          ) : (
            <GlassCard>
              <h3 className="text-sm font-bold uppercase tracking-widest gold-text mb-3">
                Trade MUVA right here
              </h3>
              <p className="text-sm muted-text mb-3">
                Your native swap terminal is mounted above — buy and sell MUVA
                in-app. You never leave this webapp.
              </p>
              <a
                href="#muva-trade"
                onClick={(event) => {
                  event.preventDefault();
                  document
                    .getElementById("muva-trade")
                    ?.scrollIntoView({ behavior: "smooth", block: "start" });
                }}
                className="px-4 py-2.5 rounded-xl border border-emerald-500/30 bg-emerald-500/10 text-sm font-bold text-emerald-100 hover:bg-emerald-500/20 hover:border-emerald-400/50 transition-colors text-center inline-flex items-center justify-center gap-2 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/60"
              >
                Trade MUVA now
              </a>
            </GlassCard>
          )}
        </div>
      </section>
    </div>
  );
}

function StatusRow({
  label,
  value,
  done = false,
}: {
  label: string;
  value: string;
  done?: boolean;
}) {
  return (
    <div className="flex items-center justify-between gap-3">
      <dt className="flex items-center gap-2 muted-text text-xs font-semibold uppercase tracking-widest">
        {done ? (
          <CheckIcon className="h-4 w-4 shrink-0 text-emerald-400" />
        ) : (
          <span className="h-4 w-4 shrink-0 rounded-full border border-white/20" />
        )}
        {label}
      </dt>
      <dd
        className={`text-xs font-bold tabular-nums ${
          done ? "text-emerald-300" : "text-amber-300"
        }`}
      >
        {value}
      </dd>
    </div>
  );
}

function PoolRow({
  label,
  value,
  href,
}: {
  label: string;
  value: string;
  href: string;
}) {
  return (
    <div className="flex items-center justify-between gap-3">
      <dt className="muted-text text-xs font-semibold uppercase tracking-widest shrink-0">
        {label}
      </dt>
      <dd>
        <a
          href={href}
          target="_blank"
          rel="noopener noreferrer"
          className="text-xs font-mono text-gold-strong hover:underline"
          title={value}
        >
          {shortenAddress(value)}
        </a>
      </dd>
    </div>
  );
}