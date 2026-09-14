"use client";

import { useState } from "react";
import { useBondingCurve } from "@/hooks/useBondingCurve";
import { GlassCard } from "@/components/ui/GlassCard";
import { ProgressBar } from "@/components/ui/ProgressBar";
import { DataState } from "@/components/ui/DataState";
import { Modal } from "@/components/ui/Modal";
import { AnimatedNumber } from "@/components/ui/AnimatedNumber";
import { InfoIcon } from "@/components/ui/icons";
import { formatNumber, formatCompact } from "@/lib/formatting";

const RING_RADIUS = 42;
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;

export function BondingCurveCard() {
  const { data, reload } = useBondingCurve();
  const [showExplain, setShowExplain] = useState(false);
  const remaining =
    data.currentSol !== null ? Math.max(data.targetSol - data.currentSol, 0) : null;

  const pct =
    data.progressPct !== null ? Math.min(Math.max(data.progressPct, 0), 100) : 0;
  const dashOffset = RING_CIRCUMFERENCE * (1 - pct / 100);

  return (
    <GlassCard>
      <div className="flex items-center justify-between mb-3">
        <h3 className="text-sm font-bold uppercase tracking-widest">
          Bonding Curve
        </h3>
        <span
          className={`rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider ${
            data.progressPct !== null && data.progressPct >= 100
              ? "bg-emerald-500/10 text-emerald-400"
              : "bg-gold/10 text-gold-strong"
          }`}
        >
          {data.progressPct !== null && data.progressPct >= 100
            ? "Graduated"
            : "Pre-graduation"}
        </span>
      </div>

      <DataState
        status={data.status}
        loadingLines={4}
        loadingMessage="Loading bonding curve state..."
        onRetry={reload}
        unavailableMessage="Bonding curve data unavailable"
      >
        <div className="flex items-center gap-5">
          <div className="relative h-24 w-24 shrink-0">
            <svg
              viewBox="0 0 100 100"
              className="h-full w-full -rotate-90"
              aria-hidden
            >
              <defs>
                <linearGradient id="bc-gold" x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" stopColor="#e6c455" />
                  <stop offset="100%" stopColor="#9c7c1c" />
                </linearGradient>
              </defs>
              <circle
                cx="50"
                cy="50"
                r={RING_RADIUS}
                fill="none"
                stroke="rgba(255,255,255,0.08)"
                strokeWidth="8"
              />
              <circle
                cx="50"
                cy="50"
                r={RING_RADIUS}
                fill="none"
                stroke="url(#bc-gold)"
                strokeWidth="8"
                strokeLinecap="round"
                strokeDasharray={RING_CIRCUMFERENCE}
                strokeDashoffset={dashOffset}
                style={{ transition: "stroke-dashoffset 0.8s ease" }}
              />
            </svg>
            <div className="absolute inset-0 flex items-center justify-center">
              <AnimatedNumber
                value={data.progressPct}
                format={(v) => `${formatNumber(v, 1)}%`}
                className="text-sm font-black gold-text"
              />
            </div>
          </div>

          <div className="min-w-0 flex-1">
            <p className="muted-text text-[0.65rem] uppercase tracking-widest mb-1">
              Current Progress
            </p>
            <p className="text-lg font-bold tabular-nums">
              {data.currentSol !== null
                ? `${formatNumber(data.currentSol, 3)} SOL`
                : "--"}
              <span className="muted-text font-normal text-sm">
                {" "}
                / {formatNumber(data.targetSol, 2)} SOL
              </span>
            </p>
            {data.progressPct !== null && (
              <ProgressBar
                className="mt-3"
                value={data.progressPct}
                label={
                  data.progressPct >= 100
                    ? "Graduation target reached"
                    : `${formatCompact(data.targetSol - (data.currentSol ?? 0))} SOL remaining to graduation`
                }
              />
            )}
          </div>
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs muted-text">
            Graduation Target:{" "}
            <span className="gold-text font-semibold">85 SOL</span>
          </p>
          <button
            type="button"
            onClick={() => setShowExplain(true)}
            className="icon-btn inline-flex items-center gap-1 text-xs"
          >
            <InfoIcon className="h-3.5 w-3.5" />
            How graduation works
          </button>
        </div>
        {remaining !== null && data.progressPct !== null && data.progressPct < 100 && (
          <p className="mt-1 text-xs muted-text">
            Graduation watch:{" "}
            <span className="gold-text font-semibold tabular-nums">
              {formatNumber(remaining, 2)} SOL
            </span>{" "}
            remaining until the curve graduates
          </p>
        )}
        {data.progressPct !== null && data.progressPct >= 100 && (
          <p className="mt-1 text-xs text-emerald-400">
            The bonding curve has graduated to liquidity.
          </p>
        )}
        <p className="mt-3 text-[0.65rem] muted-text border-t border-white/5 pt-2 leading-relaxed">
          Until graduation, every buy and sell is matched inside the bonding-curve
          contract — the liquidity cannot be withdrawn by anyone, including the
          creator.
        </p>
      </DataState>

      <Modal
        open={showExplain}
        title="How Graduation Works"
        onClose={() => setShowExplain(false)}
      >
        <div className="space-y-0">
          {[
            {
              icon: (
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden className="h-4 w-4">
                  <path d="M4 19V5" />
                  <path d="M4 19h16" />
                  <path d="m7 14 3-3 3 2 4-5" />
                </svg>
              ),
              title: "Fair launch on the curve",
              body:
                "MULO launched on a bonding curve — a smart contract that sets the price as buyers purchase tokens. No presale, no team allocation. Buying earlier means a lower entry price.",
            },
            {
              icon: (
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden className="h-4 w-4">
                  <path d="M4.5 16.5c-1.5 1.5-2 5-2 5s3.5-.5 5-2l-1-1-1-2-1-1Z" />
                  <path d="M12 15l-3-3a22 22 0 0 1 2-3.95A12.88 12.88 0 0 1 22 2c0 2.72-.78 7.5-6 11a22.35 22.35 0 0 1-4 2Z" />
                  <path d="M9 12H4s.55-3.03 2-4c1.62-1.08 5 0 5 0" />
                  <path d="M12 15v5s3.03-.55 4-2c1.08-1.62 0-5 0-5" />
                </svg>
              ),
              title: "Graduation at 85 SOL",
              body:
                "When the curve reaches 85 SOL, it 'graduates': the remaining curve tokens are deposited into a Raydium AMM liquidity pool alongside the launch reserve.",
            },
            {
              icon: (
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden className="h-4 w-4">
                  <path d="M3 8.5 12 3l9 5.5V14a9 9 0 0 1-18 0V8.5Z" />
                  <path d="M9.5 11.5 12 13l2.5-1.5" />
                  <path d="M10 13h4" />
                  <path d="M10 16h4" />
                  <path d="M12 11v5" />
                </svg>
              ),
              title: "LP burned permanently",
              body:
                "The liquidity pool tokens are burned permanently — liquidity becomes non-withdrawable by anyone, including the creator.",
            },
          ].map((step, index) => (
            <div key={step.title} className="relative flex gap-3 pb-4 last:pb-0">
              {index < 2 && (
                <span
                  className="absolute left-[13px] top-8 h-[calc(100%-2rem)] w-px bg-gradient-to-b from-gold/40 to-transparent"
                  aria-hidden
                />
              )}
              <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-gold/30 bg-gold/10 text-gold-strong">
                {step.icon}
              </span>
              <div className="min-w-0 text-sm muted-text leading-relaxed">
                <p className="text-foreground font-bold">{step.title}</p>
                <p className="mt-1 text-[0.8rem]">{step.body}</p>
              </div>
            </div>
          ))}
          <p className="text-xs muted-text pt-2 border-t border-white/5 mt-2">
            Trades move to the Raydium pool after graduation. The exact timing is
            public on-chain state that this dashboard tracks live.
          </p>
        </div>
      </Modal>
    </GlassCard>
  );
}