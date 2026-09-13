"use client";

import { GlassCard } from "@/components/ui/GlassCard";
import { DataState } from "@/components/ui/DataState";
import { Badge } from "@/components/ui/Badge";
import { ShieldIcon, ExternalIcon } from "@/components/ui/icons";
import { useTrustPack } from "@/hooks/useTrustPack";
import { MULOCOIN } from "@/lib/mulocoin";
import type { RugCheckRisk } from "@/types";

const RISK_LEVEL_STYLES: Record<
  RugCheckRisk["level"],
  { dot: string; text: string; label: string }
> = {
  danger: { dot: "bg-red-400", text: "text-red-400", label: "danger" },
  warn: { dot: "bg-amber-400", text: "text-amber-400", label: "warning" },
  info: { dot: "bg-sky-400", text: "text-sky-400", label: "info" },
  unknown: { dot: "bg-white/30", text: "text-muted", label: "unknown" },
};

export function ThirdPartyRiskCard() {
  const { status, data, reload } = useTrustPack();
  const rugcheck = data?.rugcheck ?? null;
  const score100 = rugcheck?.score100 ?? null;

  const scoreVariant =
    score100 === null
      ? "gray"
      : score100 >= 70
        ? "green"
        : score100 >= 40
          ? "amber"
          : "red";

  const scoreLabel = (() => {
    if (score100 === null) return "NO SCORE";
    if (score100 >= 70) return "LOW RISK";
    if (score100 >= 40) return "MODERATE RISK";
    return "HIGH RISK";
  })();

  return (
    <GlassCard>
      <div className="flex items-center justify-between mb-3">
        <h3 className="flex items-center gap-2 text-sm font-bold uppercase tracking-widest">
          <ShieldIcon className="h-4 w-4 text-emerald-400" />
          Third-Party Risk Screens
        </h3>
        <Badge variant="gray">Live</Badge>
      </div>

      <DataState
        status={status}
        loadingLines={4}
        loadingMessage="Checking external security screens..."
        onRetry={reload}
        unavailableMessage="External risk screens unavailable right now"
      >
        {rugcheck && (
          <>
            <div className="flex items-center gap-4">
              <div className="flex items-end gap-1">
                <span className="text-4xl font-black gold-gradient-text tabular-nums">
                  {score100 !== null ? score100 : "--"}
                </span>
                <span className="text-xs muted-text mb-1">/100</span>
              </div>
              <div className="flex flex-col gap-1.5">
                <Badge variant={scoreVariant}>{scoreLabel}</Badge>
                <span className="text-[0.65rem] muted-text">
                  RugCheck.xyz scan
                </span>
              </div>
            </div>

            <ul className="mt-3 space-y-1.5">
              {rugcheck.risks.length === 0 ? (
                <li className="flex items-center gap-2 rounded-lg bg-emerald-500/[0.06] border border-emerald-500/20 px-3 py-2 text-xs text-emerald-400 font-semibold">
                  ✓ No risks flagged by RugCheck
                </li>
              ) : (
                rugcheck.risks.map((risk) => {
                  const style = RISK_LEVEL_STYLES[risk.level];
                  return (
                    <li
                      key={risk.name}
                      className="flex items-center justify-between gap-2 rounded-lg bg-white/[0.03] border border-white/5 px-3 py-2 text-xs"
                    >
                      <span className="muted-text">{risk.name}</span>
                      <span className={`inline-flex items-center gap-1.5 font-semibold ${style.text}`}>
                        <span
                          className={`h-1.5 w-1.5 rounded-full ${style.dot}`}
                          aria-hidden
                        />
                        {style.label}
                      </span>
                    </li>
                  );
                })
              )}
            </ul>

            {rugcheck.lpLockedPct !== null && (
              <p className="mt-2 text-xs muted-text">
                Reported LP locked:{" "}
                <span className="text-foreground font-semibold tabular-nums">
                  {rugcheck.lpLockedPct.toFixed(1)}%
                </span>
              </p>
            )}

            <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-white/5 pt-3">
              <a
                href={rugcheck.url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-xs font-semibold gold-text hover:text-gold-strong"
              >
                Open full RugCheck report
                <ExternalIcon className="h-3 w-3" />
              </a>
              <a
                href={`https://dexscreener.com/solana/${MULOCOIN.mint}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-xs font-semibold muted-text hover:text-gold-strong"
              >
                DexScreener risk tab
                <ExternalIcon className="h-3 w-3" />
              </a>
            </div>
          </>
        )}
        {!rugcheck && (
          <p className="text-xs muted-text">
            No external scan registered for this token yet.
          </p>
        )}

        <p className="mt-3 text-[0.65rem] muted-text border-t border-white/5 pt-2 leading-relaxed">
          Third-party screens are informational — they do not guarantee safety.
          Always verify on-chain before trading.
        </p>
      </DataState>
    </GlassCard>
  );
}