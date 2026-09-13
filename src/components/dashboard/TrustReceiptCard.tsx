"use client";

import { GlassCard } from "@/components/ui/GlassCard";
import { DataState } from "@/components/ui/DataState";
import { Badge } from "@/components/ui/Badge";
import { VaultIcon, ExternalIcon } from "@/components/ui/icons";
import { useTrustPack } from "@/hooks/useTrustPack";
import { MULOCOIN } from "@/lib/mulocoin";
import {
  shortenAddress,
  formatPercent,
  formatRelativeTime,
} from "@/lib/formatting";

function LedgerRow({
  label,
  value,
  tone,
  verifyHref,
}: {
  label: string;
  value: string;
  tone: "pass" | "warning" | "fail" | "neutral";
  verifyHref?: string;
}) {
  const toneClass =
    tone === "pass"
      ? "text-emerald-400"
      : tone === "warning"
        ? "text-amber-400"
        : tone === "fail"
          ? "text-red-400"
          : "text-foreground";
  return (
    <li className="flex items-center justify-between gap-2 rounded-lg bg-white/[0.03] border border-white/5 px-3 py-2">
      <span className="muted-text text-xs">{label}</span>
      <span className="flex items-center gap-2">
        <span className={`text-xs font-semibold tabular-nums ${toneClass}`}>
          {value}
        </span>
        {verifyHref && (
          <a
            href={verifyHref}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={`Verify ${label} on Solscan`}
            className="text-muted hover:text-gold-strong"
          >
            <ExternalIcon className="h-3 w-3" />
          </a>
        )}
      </span>
    </li>
  );
}

export function TrustReceiptCard() {
  const { status, data, reload } = useTrustPack();
  const mintExplorer = `https://solscan.io/token/${MULOCOIN.mint}`;
  const creator = data?.creator ?? null;
  const lastVerifiedAt = data?.lastVerifiedAt ?? null;
  const creatorExplorer = creator?.wallet
    ? `https://solscan.io/account/${creator.wallet}`
    : undefined;

  const mintTone =
    data?.mintAuthority === null
      ? "pass"
      : data?.mintAuthority === MULOCOIN.creatorWallet
        ? "fail"
        : "warning";
  const freezeTone = data?.freezeAuthority === null ? "pass" : "warning";
  const creatorTone =
    creator?.holdingPct === null || creator?.holdingPct === undefined
      ? "neutral"
      : creator.holdingPct >= 15
        ? "warning"
        : "pass";
  const nonPoolConcentrationPct = data?.nonPoolConcentrationPct ?? null;
  const nonPoolTone = nonPoolConcentrationPct === null
      ? "neutral"
      : nonPoolConcentrationPct >= 40
        ? "warning"
        : "pass";

  return (
    <GlassCard>
      <div className="flex items-center justify-between mb-3">
        <h3 className="flex items-center gap-2 text-sm font-bold uppercase tracking-widest">
          <VaultIcon className="h-4 w-4 text-gold-strong" />
          On-chain Trust Ledger
        </h3>
        <Badge variant="green" pulse>
          Live
        </Badge>
      </div>

      <DataState
        status={status}
        loadingLines={4}
        loadingMessage="Reading on-chain security facts..."
        onRetry={reload}
        unavailableMessage="On-chain trust data unavailable right now"
      >
        <ul className="space-y-1.5">
          <LedgerRow
            label="Mint Authority"
            value={
              data?.mintAuthority === null
                ? "Renounced ✓"
                : data?.mintAuthority
                  ? `Set · ${shortenAddress(data.mintAuthority, 4)}`
                  : "--"
            }
            tone={mintTone}
            verifyHref={mintExplorer}
          />
          <LedgerRow
            label="Freeze Authority"
            value={
              data?.freezeAuthority === null
                ? "Not set ✓"
                : data?.freezeAuthority
                  ? "Set ⚠"
                  : "--"
            }
            tone={freezeTone}
            verifyHref={mintExplorer}
          />
          <LedgerRow
            label="Creator Holding"
            value={
              creator?.holdingPct !== null && creator?.holdingPct !== undefined
                ? formatPercent(creator.holdingPct, 2)
                : "--"
            }
            tone={creatorTone}
            verifyHref={creatorExplorer}
          />
          <LedgerRow
            label="Non-Pool Share"
            value={
              nonPoolConcentrationPct !== null
                ? formatPercent(nonPoolConcentrationPct, 2)
                : "--"
            }
            tone={nonPoolTone}
            verifyHref={mintExplorer}
          />
        </ul>

        <p className="mt-2 text-[0.68rem] muted-text leading-relaxed">
          Non-pool share sums the largest token accounts that are not owned by
          the bonding-curve contract, so a fair-launch curve reads honestly.
        </p>

        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-white/5 pt-3">
          <span className="text-[0.65rem] muted-text" suppressHydrationWarning>
            Last verified {lastVerifiedAt ? formatRelativeTime(lastVerifiedAt) : "--"}
          </span>
          <a
            href={mintExplorer}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 text-xs font-semibold gold-text hover:text-gold-strong"
          >
            Verify on Solscan
            <ExternalIcon className="h-3 w-3" />
          </a>
        </div>
      </DataState>
    </GlassCard>
  );
}