"use client";

import { useTrustPack } from "@/hooks/useTrustPack";
import { useBondingCurve } from "@/hooks/useBondingCurve";
import { ShieldIcon, ExternalIcon } from "@/components/ui/icons";
import { MULOCOIN } from "@/lib/mulocoin";
import { formatPercent, formatRelativeTime } from "@/lib/formatting";

export function LiveOnChainStrip() {
  const { data: trust } = useTrustPack();
  const { data: curve } = useBondingCurve();

  const mintRenounced = trust?.mintAuthority === null;
  const rugcheckScore = trust?.rugcheck?.score100 ?? null;
  const lastVerified = trust?.lastVerifiedAt ?? null;
  const solscanUrl = `https://solscan.io/token/${MULOCOIN.mint}`;

  return (
    <div className="border-y border-white/5 bg-[#08080a]/70">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-x-5 gap-y-1 px-4 py-2 text-[0.65rem] muted-text md:px-8">
        <span className="inline-flex items-center gap-1.5 font-bold uppercase tracking-widest text-emerald-400">
          <ShieldIcon className="h-3.5 w-3.5" />
          Live on-chain
        </span>
        <span>
          Mint authority:{" "}
          {mintRenounced ? (
            <span className="font-semibold text-emerald-400">renounced</span>
          ) : (
            <span className="font-semibold text-amber-400">set</span>
          )}
        </span>
        <span>
          Curve:{" "}
          <span className="font-semibold text-foreground tabular-nums">
            {formatPercent(curve.progressPct, 0)}
          </span>
        </span>
        <span>
          RugCheck:{" "}
          <span className="font-semibold text-foreground tabular-nums">
            {rugcheckScore !== null ? `${rugcheckScore}/100` : "--"}
          </span>
        </span>
        <a
          href={solscanUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1 font-semibold text-gold-strong hover:underline"
        >
          Verify on Solscan
          <ExternalIcon className="h-3 w-3" />
        </a>
        <span className="ml-auto" suppressHydrationWarning>
          Updated {formatRelativeTime(lastVerified)}
        </span>
      </div>
    </div>
  );
}