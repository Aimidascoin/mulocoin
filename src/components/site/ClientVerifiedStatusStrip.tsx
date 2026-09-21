"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  formatSolShort,
  formatNumber,
  formatCompact,
} from "@/lib/formatting";
import { MULOCOIN } from "@/lib/mulocoin";
import { ShieldIcon, ExternalIcon } from "@/components/ui/icons";

interface Snapshot {
  at: number | null;
  priceUsd: number | null;
  priceSol: number | null;
  curveSol: number | null;
  curveTarget: number | null;
  curvePct: number | null;
  mintAuthorityRenounced: boolean | null;
  freezeAuthorityNone: boolean | null;
  rugcheckScore: number | null;
  rugcheckRisks: number | null;
  concentrationPct: number | null;
  creatorPct: number | null;
  holderCount: number | null;
  confirmedTrades: number | null;
  tradingEnabled: boolean | null;
  supplyCirculating: number | null;
  supplyLocked: number | null;
  supplySymbol: string | null;
}

const POLL_MS = 45_000;

function Fact({
  label,
  value,
  sub,
  strong = false,
  muted = false,
}: {
  label: string;
  value: string;
  sub?: string;
  strong?: boolean;
  muted?: boolean;
}) {
  return (
    <div className="rounded-xl border border-white/5 bg-white/[0.03] px-3 py-2.5">
      <div
        className={`text-[0.58rem] font-bold uppercase tracking-widest muted-text`}
      >
        {label}
      </div>
      <div
        className={`mt-1 text-sm font-black tabular-nums leading-tight ${
          strong ? "text-gold" : muted ? "muted-text" : "text-white"
        }`}
      >
        {value}
      </div>
      {sub && (
        <div className="mt-0.5 text-[0.6rem] muted-text leading-tight">{sub}</div>
      )}
    </div>
  );
}

function valueOr(v: string | null, fallback = "--"): string {
  return v === null ? fallback : v;
}

export function ClientVerifiedStatusStrip() {
  const [s, setS] = useState<Snapshot | null>(null);

  useEffect(() => {
    let active = true;

    async function load() {
      try {
        const res = await fetch("/api/mulocoin/snapshot", { cache: "no-store" });
        const json = (await res.json().catch(() => null)) as {
          success?: boolean;
          data?: Snapshot | null;
        } | null;
        if (active && json?.success && json?.data) {
          setS(json.data);
        }
      } catch {
        // transient failures keep previous data
      }
    }

    load();
    const id = setInterval(load, POLL_MS);
    return () => {
      active = false;
      clearInterval(id);
    };
  }, []);

  if (!s) {
    return (
      <section className="rounded-2xl border border-gold/30 bg-gradient-to-r from-gold/15 via-white/[0.03] to-gold/10 px-4 md:px-6 py-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <ShieldIcon className="h-4 w-4 text-gold" />
            <p className="text-[0.65rem] font-black uppercase tracking-[0.3em] text-gold">
              Live verified snapshot
            </p>
          </div>
          <div className="flex items-center gap-3 text-[0.62rem] muted-text">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 animate-pulse rounded-full bg-amber-400" />
              <span className="font-bold uppercase tracking-widest">
                Loading…
              </span>
            </span>
          </div>
        </div>
        <div className="mt-3 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2">
          {["Price", "Bonding Curve", "Mint Authority", "Freeze Authority", "RugCheck"].map(
            (label) => (
              <Fact key={label} label={label} value="Loading…" muted />
            )
          )}
        </div>
      </section>
    );
  }

  const verifiedAt =
    s.at !== null
      ? `Verified ${new Date(s.at).toLocaleTimeString()}`
      : "Verifying now";

  const priceUsd =
    s.priceUsd !== null
      ? `$${formatNumber(s.priceUsd, Math.abs(s.priceUsd) < 0.001 ? 8 : 6)}`
      : null;

  return (
    <section className="rounded-2xl border border-gold/30 bg-gradient-to-r from-gold/15 via-white/[0.03] to-gold/10 px-4 md:px-6 py-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <ShieldIcon className="h-4 w-4 text-gold" />
          <p className="text-[0.65rem] font-black uppercase tracking-[0.3em] text-gold">
            Live verified snapshot
          </p>
        </div>
        <div className="flex items-center gap-3 text-[0.62rem] muted-text">
          <span className="inline-flex items-center gap-1.5">
            <span
              className={`h-2 w-2 rounded-full ${
                s.tradingEnabled === true ? "bg-emerald-400" : "bg-amber-400"
              }`}
            />
            <span className="font-bold uppercase tracking-widest">
              {s.tradingEnabled === true
                ? "Trading live"
                : s.tradingEnabled === false
                  ? "Trading verifying"
                  : "Trading check pending"}
            </span>
          </span>
          <span className="tabular-nums">{verifiedAt}</span>
          <Link
            href="/status"
            className="inline-flex items-center gap-1 font-bold text-gold hover:text-gold-strong transition-colors"
          >
            Data Status <ExternalIcon className="h-3 w-3" />
          </Link>
        </div>
      </div>

      <div className="mt-3 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2">
        <Fact
          label="Price"
          value={valueOr(s.priceSol !== null ? formatSolShort(s.priceSol) : null)}
          sub={priceUsd ? `≈ ${priceUsd}` : "awaiting USD quote"}
        />
        <Fact
          label="Bonding Curve"
          value={valueOr(
            `${formatNumber(s.curveSol ?? NaN, 2)} / ${formatNumber(s.curveTarget ?? NaN, 0)} SOL`
          )}
          sub={
            s.curvePct !== null
              ? `${formatNumber(s.curvePct, 1)}% to graduation · virtual-reserve basis (matches pump.fun)`
              : "virtual-reserve basis (matches pump.fun)"
          }
          strong
        />
        <Fact
          label="Mint Authority"
          value={
            s.mintAuthorityRenounced === null
              ? "--"
              : s.mintAuthorityRenounced
                ? "Renounced"
                : "Set"
          }
          sub={
            s.mintAuthorityRenounced === true
              ? `verified on-chain · ${MULOCOIN.symbol}`
              : "checking on-chain"
          }
        />
        <Fact
          label="Freeze Authority"
          value={
            s.freezeAuthorityNone === null
              ? "--"
              : s.freezeAuthorityNone
                ? "None"
                : "Set"
          }
        />
        <Fact
          label="RugCheck"
          value={
            s.rugcheckScore !== null
              ? `${s.rugcheckScore}/100`
              : "--"
          }
          sub={
            s.rugcheckRisks !== null
              ? `${s.rugcheckRisks} risks`
              : "automated scan"
          }
          strong
        />
      </div>

      <div className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-white/5 pt-2.5 text-[0.62rem] muted-text">
        <span>
          <span className="font-bold text-foreground/80">Accounts:</span>{" "}
          {s.holderCount !== null
            ? `${formatCompact(s.holderCount)} tracked`
            : "--"}
        </span>
        <span>
          <span className="font-bold text-foreground/80">Confirmed trades:</span>{" "}
          {s.confirmedTrades !== null
            ? `${formatCompact(s.confirmedTrades)}`
            : "--"}
        </span>
        <span>
          <span className="font-bold text-foreground/80">
            Non-pool concentration:
          </span>{" "}
          {s.concentrationPct !== null
            ? `${formatNumber(s.concentrationPct, 2)}%`
            : "--"}
        </span>
        <span className="ml-auto inline-flex items-center gap-3">
          <a
            href={`https://solscan.io/token/${MULOCOIN.mint}`}
            target="_blank"
            rel="noopener noreferrer"
            className="hover:text-gold transition-colors"
          >
            Solscan <ExternalIcon className="h-2.5 w-2.5 inline-block ml-0.5" />
          </a>
          <a
            href={`https://rugcheck.xyz/tokens/${MULOCOIN.mint}`}
            target="_blank"
            rel="noopener noreferrer"
            className="hover:text-gold transition-colors"
          >
            RugCheck <ExternalIcon className="h-2.5 w-2.5 inline-block ml-0.5" />
          </a>
        </span>
      </div>
    </section>
  );
}