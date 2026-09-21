"use client";

import Image from "next/image";
import Link from "next/link";
import { GlassCard } from "@/components/ui/GlassCard";
import { useMuvaMarket } from "@/hooks/useMuvaMarket";
import { formatNumber, formatSol } from "@/lib/formatting";

export function MuvaLaunchCard() {
  const { data } = useMuvaMarket();
  const p = data.pool;
  const curveComplete = p.enabled && p.curveComplete;

  return (
    <GlassCard className="border-gold/25 bg-gradient-to-br from-[rgba(212,175,55,0.10)] to-transparent">
      <Image
        src="/branding/mulocoin-hero-art-2.jpg"
        alt="MuloCoin MUVA — Meteora DBC"
        width={1500}
        height={500}
        priority
        sizes="100vw"
        className="-mx-3 -mt-3 mb-1 h-24 md:h-32 w-[calc(100%+1.5rem)] rounded-xl object-contain ring-1 ring-gold/25"
      />
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-[0.6rem] font-bold uppercase tracking-[0.3em] text-gold-strong">
            Game 2 · Live
          </p>
          <p className="mt-2 text-lg font-black gold-gradient-text">
            MULO VAULT (MUVA)
          </p>
          <p className="mt-1 text-xs muted-text">
            Treasury &amp; ecosystem token · Meteora DBC
          </p>
        </div>
        <span className="shrink-0 rounded-full border border-gold/40 bg-gold/10 px-2.5 py-1 text-[0.6rem] font-bold uppercase tracking-widest text-gold-strong">
          Live
        </span>
      </div>

      <div className="mt-4 text-sm">
        <div className="flex items-baseline justify-between">
          <span className="muted-text text-xs">Price</span>
          <span className="font-bold tabular-nums">
            {formatSol(p.priceSol)}
          </span>
        </div>
      </div>

      <div className="mt-3">
        <div className="mb-1 flex items-baseline justify-between">
          <span className="muted-text text-[0.6rem] font-semibold uppercase tracking-widest">
            Curve → DAMM
          </span>
          <span className="text-[0.6rem] gold-text font-bold">
            {curveComplete ? "Complete" : `${formatNumber(p.progressPct, 1)}%`}
          </span>
        </div>
        <div className="h-1.5 w-full rounded-full bg-white/10 overflow-hidden">
          <div
            className="h-full rounded-full bg-gradient-to-r from-gold/70 to-gold"
            style={{ width: `${Math.max(curveComplete ? 100 : 0.5, p.progressPct)}%` }}
          />
        </div>
      </div>

      <Link
        href="/muva#muva-trade"
        className="mt-4 block text-center rounded-xl border border-gold/40 bg-gold/10 px-4 py-2 text-xs font-bold uppercase tracking-widest text-gold-strong hover:bg-gold/20 transition-colors"
      >
        View MUVA
      </Link>
    </GlassCard>
  );
}