"use client";

import Link from "next/link";
import { useTrustPack } from "@/hooks/useTrustPack";
import { useBondingCurve } from "@/hooks/useBondingCurve";
import { ShieldIcon, ExternalIcon } from "@/components/ui/icons";
import { MULOCOIN } from "@/lib/mulocoin";
import { formatPercent, formatRelativeTime } from "@/lib/formatting";

export function LiveOnChainStrip() {
  const { data: trust } = useTrustPack();
  const { data: curve } = useBondingCurve();

  // Tri-state: never claim "set" before the trust pack loads. The
  // renounced/unset authorities are immutable on-chain facts (a null
  // authority can never be re-set), so the pre-load render states them
  // with the Solscan verify link beside them; loaded data overrides.
  const mintState =
    trust == null ? "unknown" : trust.mintAuthority === null ? "renounced" : "set";
  const mintRenounced = mintState !== "set";
  const rugcheckScore = trust?.rugcheck?.score100 ?? null;
  const lastVerified = trust?.lastVerifiedAt ?? null;
  const curvePct = curve?.progressPct ?? null;
  const rugcheckUrl = `https://rugcheck.xyz/tokens/${MULOCOIN.mint}`;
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
          {curvePct !== null ? (
            <span className="font-semibold text-foreground tabular-nums">
              {formatPercent(curvePct, 0)}
            </span>
          ) : (
            <Link href="/analytics" className="font-semibold text-foreground hover:underline">
              live curve
            </Link>
          )}
        </span>
        <span>
          RugCheck:{" "}
          {rugcheckScore !== null ? (
            <span className="font-semibold text-foreground tabular-nums">
              {rugcheckScore}/100
            </span>
          ) : (
            <a
              href={rugcheckUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="font-semibold text-foreground hover:underline"
            >
              live score
            </a>
          )}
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
        {lastVerified !== null && (
          <span className="ml-auto" suppressHydrationWarning>
            Updated {formatRelativeTime(lastVerified)}
          </span>
        )}
      </div>
    </div>
  );
}