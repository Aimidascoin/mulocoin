"use client";

import { useAntiRug } from "@/hooks/useAntiRug";
import { GlassCard } from "@/components/ui/GlassCard";
import { DataState } from "@/components/ui/DataState";
import { Badge } from "@/components/ui/Badge";
import { antiRugFactorIcon } from "@/lib/anti-rug";
import type { AntiRugFactorStatus } from "@/types";

const STATUS_COLOR: Record<AntiRugFactorStatus, string> = {
  pass: "text-emerald-400",
  warning: "text-amber-400",
  fail: "text-red-400",
  unknown: "text-muted",
};

export function AntiRugCard() {
  const { score, status, reload } = useAntiRug();

  const riskVariant =
    score?.riskLabel === "HIGH RISK"
      ? "red"
      : score?.riskLabel === "MODERATE RISK"
        ? "amber"
        : "green";

  return (
    <GlassCard>
      <div className="flex items-center justify-between mb-3">
        <h3 className="text-sm font-bold uppercase tracking-widest">
          Anti-Rug Score
        </h3>
        <Badge variant="gray">Platform Risk Analysis</Badge>
      </div>

      <DataState
        status={status}
        loadingLines={4}
        loadingMessage="Analyzing on-chain factors..."
        onRetry={reload}
        unavailableMessage="Awaiting on-chain data to compute risk analysis"
      >
        {score && (
          <>
            <div className="flex items-center gap-3">
              <span className="text-4xl font-black gold-gradient-text tabular-nums">
                {score.score}
              </span>
              <div className="flex flex-col gap-1.5">
                <span className="text-xs muted-text">/ 100</span>
                <Badge variant={riskVariant}>{score.riskLabel}</Badge>
              </div>
            </div>
            <p className="mt-1.5 text-[0.68rem] muted-text leading-relaxed">
              Informational risk analysis based on verified on-chain factors. Not a
              guarantee of safety.
            </p>

            <ul className="mt-3 space-y-1.5">
              {score.factors.map((factor) => (
                <li
                  key={factor.key}
                  className="flex items-center justify-between gap-2 text-xs rounded-lg bg-white/[0.03] border border-white/5 px-3 py-2"
                >
                  <span className="muted-text">{factor.label}</span>
                  <span className={`font-semibold ${STATUS_COLOR[factor.status]}`}>
                    {antiRugFactorIcon(factor.status)}{" "}
                    {factor.note}
                  </span>
                </li>
              ))}
            </ul>
          </>
        )}
      </DataState>
    </GlassCard>
  );
}