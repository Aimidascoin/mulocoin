"use client";

import { formatNumber, formatSolShort } from "@/lib/formatting";
import { buildExplorerUrl } from "@/lib/wallet/wallet-service";
import { costCoverage, type GrowthPoint } from "@/lib/staking/growth";
import { GrowthBars } from "./GrowthBars";
import type { LiquidDeposit } from "@/lib/liquid-staking/types";

export interface GrowthRowProps {
  label: string;
  note: string;
  apyPct: number;
  /** Live SOL value of the position; 0 renders the empty state. */
  balanceSol: number;
  /** Recorded deposit amount, or null when there is no local record. */
  investedSol: number | null;
  /** Days since that deposit, or null when unknown. */
  sinceDays: number | null;
  /** Real gain since deposit, measured from the saved basis. */
  realGainSol: number | null;
  /** The saved basis is far from the live balance (likely a partial exit). */
  basisLooksStale: boolean;
  exitFeePct: number;
  /** Exit fee in SOL, or null when the pathway has no protocol exit fee. */
  exitFeeSol: number | null;
  points: GrowthPoint[];
  /** Verified on-chain deposits for this pathway, newest first. */
  deposits?: ReadonlyArray<LiquidDeposit>;
  /** True while the on-chain deposit read is still in progress. */
  depositsLoading?: boolean;
  /** Empty-state wording, e.g. "No Jito position yet". */
  emptyLabel: string;
  /** Show only the percentage bars and the live balance — no earnings detail. */
  percentOnly?: boolean;
}

/**
 * One pathway in the growth card: the REAL measured change of the actual
 * position as day / week / month / year bars (locked until real history
 * exists), plus the cost basis and whether the measured gain covers the exit
 * fee. No APY forecast is drawn anywhere.
 */
export function GrowthRow({
  label,
  note,
  apyPct,
  balanceSol,
  investedSol,
  sinceDays,
  realGainSol,
  basisLooksStale,
  exitFeePct,
  exitFeeSol,
  points,
  deposits = [],
  depositsLoading = false,
  emptyLabel,
  percentOnly = false,
}: GrowthRowProps) {
  const coverage = costCoverage(realGainSol, exitFeeSol);

  return (
    <div className="rounded-xl border border-white/10 bg-white/[0.02] p-3 space-y-2">
      <div className="flex items-baseline justify-between gap-2">
        <div className="text-xs font-semibold text-foreground">
          {label}
          <span className="ml-1 text-[0.55rem] font-normal muted-text">{note}</span>
        </div>
        <div className="text-xs font-semibold text-foreground tabular-nums" title="Current net APY — a rate, not a projected gain">
          {formatNumber(apyPct, 2)}% APY
        </div>
      </div>

      {balanceSol > 0 ? (
        <>
          <GrowthBars points={points} />
          <div className="space-y-0.5 text-[0.6rem] muted-text">
            <div>
              Live balance {formatSolShort(balanceSol)}
              {percentOnly ? " · real rate change" : " · measured changes only"}
            </div>
            {!percentOnly && investedSol !== null && realGainSol !== null ? (
              <>
                <div>
                  Invested {formatSolShort(investedSol)}
                  {sinceDays !== null ? ` ${formatNumber(sinceDays, 1)} days ago` : ""} ·{" "}
                  <span className={realGainSol >= 0 ? "text-emerald-300" : "text-rose-300"}>
                    {realGainSol >= 0 ? "+" : ""}
                    {formatSolShort(realGainSol)} since deposit
                  </span>
                </div>
                {basisLooksStale && (
                  <div className="text-amber-300/90">
                    ⚠ Saved deposit amount doesn&rsquo;t match this wallet&rsquo;s balance. It may
                    belong to another wallet or be an old record — check before trusting the gain.
                  </div>
                )}
              </>
            ) : percentOnly ? null : (
              <div>
                {depositsLoading
                  ? "Checking on-chain deposit history…"
                  : deposits.length > 0
                    ? "Deposit verified on-chain, but the live balance no longer matches it — showing snapshot changes only."
                    : "No deposit found on-chain or in this browser — showing snapshot changes only."}
              </div>
            )}
            {!percentOnly && deposits.length > 0 && (
              <div className="space-y-0.5 pt-0.5">
                <div className="font-semibold text-foreground/80">On-chain deposits</div>
                {deposits.map((deposit) => (
                  <div key={deposit.signature}>
                    {new Date(deposit.blockTimeMs).toLocaleDateString()} · {formatSolShort(deposit.depositedSol)} → {formatNumber(deposit.tokensReceived, 6)} tokens ·{" "}
                    <a
                      href={buildExplorerUrl("transaction", deposit.signature)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-gold-strong underline decoration-dotted hover:text-foreground"
                    >
                      tx {deposit.signature.slice(0, 8)}…
                    </a>
                  </div>
                ))}
              </div>
            )}
            {!percentOnly && exitFeeSol !== null && exitFeeSol > 0 ? (
              <div>
                Exit fee {formatNumber(exitFeePct, 2)}% = {formatSolShort(exitFeeSol)} ·{" "}
                {coverage === null ? (
                  "no measured gain to compare"
                ) : coverage.covered ? (
                  <span className="text-emerald-300">covered by real gain</span>
                ) : (
                  `not covered yet (short ${formatSolShort(coverage.shortfallSol)})`
                )}
              </div>
            ) : (
              <div>No protocol exit fee — deactivation costs only the network fee.</div>
            )}
          </div>
        </>
      ) : (
        <div className="flex h-[118px] flex-col items-center justify-center gap-1 rounded-lg border border-dashed border-white/10 px-2 text-center text-[0.65rem] muted-text">
          <span>{emptyLabel}</span>
          <span className="text-[0.55rem]">Deposit to chart your own growth.</span>
        </div>
      )}
    </div>
  );
}
