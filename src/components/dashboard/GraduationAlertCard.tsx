"use client";

import { MULOCOIN } from "@/lib/mulocoin";
import Link from "next/link";
import { useBondingCurve } from "@/hooks/useBondingCurve";
import { formatNumber, formatSolShort } from "@/lib/formatting";

function shareOnX(text: string) {
  const url = `https://x.com/intent/tweet?text=${encodeURIComponent(text)}`;
  window.open(url, "_blank", "noopener,noreferrer,width=600,height=400");
}


export function GraduationAlertCard() {
  const { data: curve } = useBondingCurve();
  const ready = curve.status === "ready";
  const pct = curve.progressPct ?? null;
  const current = curve.currentSol ?? null;
  const target = curve.targetSol;
  const graduated = ready && pct !== null && pct >= 100;

  return (
    <section className="rounded-2xl border border-emerald-500/20 bg-[#08080a] p-6 md:p-8">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-[0.65rem] font-bold uppercase tracking-[0.35em] text-emerald-400">
            {graduated ? "Graduation" : "Launch alert"}
          </p>
          <h2 className="mt-1.5 text-lg md:text-xl font-black uppercase tracking-wide text-white leading-tight">
            {graduated ? "$MULO has graduated" : "Get notified when $MULO graduates"}
          </h2>
          <p className="mt-1.5 text-xs muted-text leading-relaxed max-w-md">
            {graduated
              ? "The bonding curve has filled. Liquidity has migrated to a public AMM pool — trading continues on the trade page with live aggregator prices."
              : "One tap lands you in our private launch-alert list. When the curve hits its target and liquidity migrates, you&apos;ll know first — no spamming, and you can reply STOP anytime."}
          </p>
        </div>
        {graduated ? (
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() =>
                shareOnX(
                  `$MULO has graduated! The bonding curve is complete and liquidity has migrated to a public AMM pool.\n\nTrade now → https://mulocoin.online/trade`
                )
              }
              className="inline-flex shrink-0 items-center gap-2 rounded-full bg-[#1d9bf0] px-5 py-3 text-xs font-black tracking-widest text-white shadow-lg shadow-blue-900/40 transition-colors hover:bg-[#1a8cd8]"
            >
              SHARE ON X
            </button>
            <Link
              href="/trade"
              className="inline-flex shrink-0 items-center gap-2 rounded-full bg-[#25D366] px-6 py-3 text-xs font-black tracking-widest text-white shadow-lg shadow-emerald-900/40 transition-colors hover:bg-[#1ebe5b]"
            >
              TRADE $MULO
            </Link>
          </div>
        ) : (
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() =>
                shareOnX(
                  `$MULO bonding curve is ${pct !== null ? `${formatNumber(pct, 1)}% filled!` : "filling toward graduation!"}\n\n${
                    current !== null
                      ? `${formatSolShort(current)} SOL raised of ${formatSolShort(target)} target`
                      : `${formatSolShort(target)} SOL target`
                  }\n\nBuy now before graduation → https://mulocoin.online/trade`
                )
              }
              className="inline-flex shrink-0 items-center gap-2 rounded-full bg-[#1d9bf0] px-5 py-3 text-xs font-black tracking-widest text-white shadow-lg shadow-blue-900/40 transition-colors hover:bg-[#1a8cd8]"
            >
              SHARE ON X
            </button>
          </div>
        )}
      </div>

      <div className="mt-5 grid grid-cols-3 gap-3 text-center">
        <div className="rounded-xl border border-white/5 bg-white/[0.02] px-3 py-3">
          <p className="text-lg md:text-xl font-black tabular-nums text-emerald-400">
            {ready && pct !== null ? `${formatNumber(pct, 1)}%` : "Live"}
          </p>
          <p className="mt-0.5 text-[0.6rem] uppercase tracking-widest muted-text">
            Curve filled
          </p>
        </div>
        <div className="rounded-xl border border-white/5 bg-white/[0.02] px-3 py-3">
          <p className="text-lg md:text-xl font-black tabular-nums text-white">
            {ready && current !== null ? formatSolShort(current) : "Live"}
          </p>
          <p className="mt-0.5 text-[0.6rem] uppercase tracking-widest muted-text">
            SOL on curve
          </p>
        </div>
        <div className="rounded-xl border border-white/5 bg-white/[0.02] px-3 py-3">
          <p className="text-lg md:text-xl font-black tabular-nums text-white">
            {formatSolShort(target)}
          </p>
          <p className="mt-0.5 text-[0.6rem] uppercase tracking-widest muted-text">
            Target
          </p>
        </div>
      </div>

      <div className="mt-4 h-2.5 w-full overflow-hidden rounded-full bg-white/5">
        <div
          className="h-full rounded-full bg-gradient-to-r from-emerald-600 to-emerald-400 transition-all duration-500"
          style={{ width: `${Math.min(100, Math.max(0, pct ?? 0))}%` }}
        />
      </div>
      <p className="mt-1.5 text-[0.65rem] muted-text">
        {pct === null
          ? `Live curve progress is shown on the trade page. At graduation the curve migrates to a public PumpSwap AMM pool with permanent LP lock.`
          : pct >= 100
            ? "Graduated — liquidity has migrated to a public AMM pool."
            : `${formatNumber(pct, 1)}% of the ${formatNumber(target, 1)} SOL graduation target${
                ready ? " filled" : " (live data)"
              }. At graduation the curve migrates to a public PumpSwap AMM pool with permanent LP lock.`}
      </p>

      <p className="mt-4 text-[0.62rem] muted-text leading-relaxed">
        The list is owned and read by the MuloCoin team only. We will never ask
        for your seed phrase, and the only thing we send is launch progress —
        {MULOCOIN.symbol} verifies everything on-chain at{" "}
        <span className="text-emerald-400">/verify</span>.
      </p>
    </section>
  );
}