"use client";

import { MULOCOIN } from "@/lib/mulocoin";
import { SOCIAL_LINKS } from "@/lib/constants";
import Link from "next/link";
import { useBondingCurve } from "@/hooks/useBondingCurve";
import { formatNumber, formatSolShort } from "@/lib/formatting";
import { WhatsAppIcon } from "@/components/ui/icons";

function shareOnX(text: string) {
  const url = `https://x.com/intent/tweet?text=${encodeURIComponent(text)}`;
  window.open(url, "_blank", "noopener,noreferrer,width=600,height=400");
}

const NOTIFY_TEXT =
  "Hi MuloCoin team — add me to launch alerts so I get notified when $MULO graduates and the curve migrates to a public pool.";

export function GraduationAlertCard() {
  const { data: curve } = useBondingCurve();
  const ready = curve.status === "ready";
  const pct = curve.progressPct ?? 0;
  const current = curve.currentSol ?? null;
  const target = curve.targetSol;
  const graduated = ready && pct >= 100;
  const href = `${SOCIAL_LINKS.whatsapp || "https://wa.me/27712836773"}?text=${encodeURIComponent(
    NOTIFY_TEXT
  )}`;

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
                  `$MULO bonding curve is ${formatNumber(pct, 1)}% filled!\n\n${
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
            <a
              href={href}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex shrink-0 items-center gap-2 rounded-full bg-[#25D366] px-6 py-3 text-xs font-black tracking-widest text-white shadow-lg shadow-emerald-900/40 transition-colors hover:bg-[#1ebe5b]"
            >
              <WhatsAppIcon className="h-4 w-4" />
              WHATSAPP ALERT
            </a>
          </div>
        )}
      </div>

      <div className="mt-5 grid grid-cols-3 gap-3 text-center">
        <div className="rounded-xl border border-white/5 bg-white/[0.02] px-3 py-3">
          <p className="text-lg md:text-xl font-black tabular-nums text-emerald-400">
            {ready ? `${formatNumber(pct, 1)}%` : "--"}
          </p>
          <p className="mt-0.5 text-[0.6rem] uppercase tracking-widest muted-text">
            Curve filled
          </p>
        </div>
        <div className="rounded-xl border border-white/5 bg-white/[0.02] px-3 py-3">
          <p className="text-lg md:text-xl font-black tabular-nums text-white">
            {ready && current !== null ? formatSolShort(current) : "--"}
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
          style={{ width: `${Math.min(100, Math.max(0, pct))}%` }}
        />
      </div>
      <p className="mt-1.5 text-[0.65rem] muted-text">
        {pct >= 100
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