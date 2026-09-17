import Link from "next/link";
import { MULOCOIN } from "@/lib/mulocoin";
import { formatNumber } from "@/lib/formatting";

export function MuloValueExplainer() {
  const targetSol = MULOCOIN.graduationTargetSol;
  return (
    <section className="rounded-2xl border border-gold/25 bg-gradient-to-r from-gold/10 via-transparent to-gold/10 px-6 md:px-10 py-8 md:py-10">
      <p className="text-[0.65rem] font-bold uppercase tracking-[0.35em] text-gold-strong">
        In plain English
      </p>
      <h2 className="mt-2 text-2xl md:text-3xl font-black uppercase tracking-wide text-white leading-tight">
        How your $MULO can grow in value
      </h2>
      <p className="mt-3 max-w-3xl text-sm muted-text leading-relaxed">
        No jargon, no promises — just how it actually works. MULO lives on{" "}
        {MULOCOIN.name}&apos;s own trading curve, paired with SOL, so Solana
        matters, but MULO&apos;s price is decided by MULO&apos;s own demand.
      </p>

      <div className="mt-6 grid grid-cols-1 lg:grid-cols-2 gap-3">
        <div className="glass-card p-5">
          <p className="text-[0.65rem] font-bold uppercase tracking-widest text-gold-strong">
            The simple version
          </p>
          <ol className="mt-3 space-y-2.5">
            {[
              "When SOL does well, attention and liquidity can flow into Solana.",
              "People start looking at Solana tokens — including MULO.",
              "If they buy MULO, demand on the curve rises.",
              "Every buy pushes MULO's price up. That's how MULO grows.",
            ].map((step, i) => (
              <li key={step} className="flex items-start gap-3">
                <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full border border-gold/30 bg-gold/10 text-[0.68rem] font-bold text-gold-strong">
                  {i + 1}
                </span>
                <span className="text-sm muted-text leading-relaxed">
                  {step}
                </span>
              </li>
            ))}
          </ol>
          <p className="mt-4 rounded-xl border border-white/5 bg-white/[0.03] px-3 py-2 text-xs muted-text leading-relaxed">
            SOL going up does{" "}
            <span className="font-bold text-foreground">not</span> automatically
            make MULO go up. It just improves the chance that people come
            looking.
          </p>
        </div>

        <div className="glass-card p-5">
          <p className="text-[0.65rem] font-bold uppercase tracking-widest text-gold-strong">
            SOL matters twice
          </p>
          <p className="mt-3 text-sm muted-text leading-relaxed">
            MULO has a <span className="text-white font-semibold">price in SOL</span>{" "}
            (set by the curve) and a{" "}
            <span className="text-white font-semibold">value in USD</span>{" "}
            (which also depends on SOL&apos;s USD price).
          </p>
          <div className="mt-4 space-y-2">
            {[
              {
                line: "0.0001 SOL per MULO · SOL at $100 → about",
                value: "$0.01",
                note: "per MULO",
              },
              {
                line: "SOL rises to $150 but MULO stays 0.0001 SOL → about",
                value: "$0.015",
                note: "USD went up, MULO/SOL didn't move",
              },
              {
                line: "SOL rises AND MULO curve demand rises → about",
                value: "$0.03",
                note: "both worked together",
              },
            ].map((row) => (
              <div
                key={row.line}
                className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-white/5 bg-white/[0.02] px-3 py-2"
              >
                <span className="text-[0.72rem] muted-text">{row.line}</span>
                <span className="text-sm font-black text-gold-strong tabular-nums">
                  {row.value}
                </span>
                <span className="text-[0.62rem] muted-text w-full">{row.note}</span>
              </div>
            ))}
          </div>
          <p className="mt-3 text-[0.65rem] muted-text">
            Example numbers only — actual prices come from live curve trading,
            not illustrations.
          </p>
        </div>
      </div>

      <div className="mt-4 rounded-xl border border-gold/30 bg-gold/[0.06] px-5 py-4">
        <p className="text-[0.65rem] font-bold uppercase tracking-widest text-gold-strong">
          The golden rule
        </p>
        <p className="mt-1.5 text-sm text-white leading-relaxed">
          Every buy on the curve moves MULO&apos;s price up, and every sell moves
          it down. Solana provides the network, the trading pair and the
          attention — but MULO&apos;s own demand decides MULO&apos;s market price.
        </p>
      </div>

      <div className="mt-4 rounded-2xl border border-emerald-500/25 bg-emerald-500/[0.06] px-6 py-6 text-center md:text-left">
        <p className="text-[0.65rem] font-bold uppercase tracking-[0.35em] text-emerald-400">
          The graduation road
        </p>
        <h3 className="mt-2 text-xl md:text-2xl font-black uppercase tracking-wide text-white leading-tight">
          MULO is on the road to graduation
        </h3>
        <p className="mt-2 max-w-2xl text-sm muted-text leading-relaxed">
          The curve is working toward its{" "}
          {formatNumber(targetSol, targetSol % 1 === 0 ? 0 : 1)} SOL target.
          Discover MULO early and be part of the journey. When MULO graduates,
          you keep the MULO you hold as it enters its next trading phase. If
          demand grows, your MULO could potentially become more valuable.
        </p>
        <div className="mt-4 flex flex-wrap items-center justify-center md:justify-start gap-3">
          <Link
            href="/trade"
            className="btn btn-gold px-7 py-3 text-xs font-black tracking-[0.25em]"
          >
            DISCOVER $MULO
          </Link>
          <Link
            href="/analytics"
            className="btn btn-outline px-7 py-3 text-xs font-black tracking-[0.25em]"
          >
            LIVE CURVE PROGRESS
          </Link>
        </div>
      </div>
    </section>
  );
}