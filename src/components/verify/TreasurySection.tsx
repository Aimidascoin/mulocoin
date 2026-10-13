"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { CopyButton } from "@/components/ui/CopyButton";
import { ExternalIcon } from "@/components/ui/icons";
import { formatCompact, formatNumber, shortenAddress } from "@/lib/formatting";

interface Payout {
  wallet: string;
  quest: string;
  points: number;
  ts: number;
}

interface TreasuryData {
  treasury: {
    wallet: string;
    mulo: number | null;
    muloPctSupply: number | null;
    sol: number | null;
  };
  feeEarnings: { wallet: string; balanceSol: number | null };
  curve: { currentSol: number; targetSol: number; progressPct: number } | null;
  rewards:
    | { configured: false; degraded?: boolean }
    | {
        configured: true;
        day: string;
        poolUsed: number;
        poolCap: number;
        walletCap: number;
        questCount: number;
        totalIssued: number;
        payouts: Payout[];
        pendingLiabilityMulo?: number;
        redeemedTotalMulo?: number;
      };
}

function prettifyQuest(id: string): string {
  return id.split("-").map((w) => (w ? w[0].toUpperCase() + w.slice(1) : w)).join(" ");
}

export function TreasurySection() {
  const [data, setData] = useState<TreasuryData | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    fetch("/api/mulocoin/treasury")
      .then((res) => res.json().catch(() => null) as Promise<{ success: boolean; data?: TreasuryData } | null>)
      .then((json) => {
        if (json?.success && json.data) setData(json.data);
        else setFailed(true);
      })
      .catch(() => setFailed(true));
  }, []);

  return (
    <section className="rounded-2xl border border-white/5 bg-white/[0.02] p-6 md:p-10">
      <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
        <p className="text-[0.65rem] font-bold uppercase tracking-[0.3em] text-gold-strong">
          Treasury, live
        </p>
        <span className="text-[0.62rem] muted-text tabular-nums">
          {data ? "Read from Solana just now" : failed ? "Unavailable right now" : "Loading…"}
        </span>
      </div>

      {!data && !failed && (
        <p className="mt-4 text-sm muted-text">Loading treasury balances…</p>
      )}
      {failed && (
        <p className="mt-4 text-sm text-amber-400">
          Treasury data is unreachable right now. Check the wallet directly on Solscan instead of trusting a cached number.
        </p>
      )}

      {data && (
        <>
          <div className="mt-4 grid grid-cols-2 lg:grid-cols-4 gap-2">
            <Stat
              label="Treasury MULO"
              value={data.treasury.mulo === null ? "—" : `${formatCompact(data.treasury.mulo)} MULO`}
              sub={
                data.treasury.muloPctSupply === null
                  ? "balance unreadable"
                  : `${formatNumber(data.treasury.muloPctSupply, 2)}% of supply`
              }
            />
            <Stat
              label="Treasury SOL"
              value={data.treasury.sol === null ? "—" : `${formatNumber(data.treasury.sol, 4)} SOL`}
              sub="creator wallet"
            />
            <Stat
              label="Fee earnings"
              value={data.feeEarnings.balanceSol === null ? "—" : `${formatNumber(data.feeEarnings.balanceSol, 4)} SOL`}
              sub="partner wallet"
            />
            <Stat
              label="Curve progress"
              value={data.curve ? `${formatNumber(data.curve.progressPct, 2)}%` : "—"}
              sub={
                data.curve
                  ? `${formatNumber(data.curve.currentSol, 4)} / ${data.curve.targetSol} SOL`
                  : "curve unreadable"
              }
            />
          </div>

          <div className="mt-3 flex items-center gap-2 text-xs">
            <code className="font-mono text-[0.7rem] text-foreground/80 break-all">
              {data.treasury.wallet}
            </code>
            <CopyButton value={data.treasury.wallet} className="!p-0" />
            <a
              href={`https://solscan.io/account/${data.treasury.wallet}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 text-[0.65rem] font-bold text-gold hover:text-gold-strong transition-colors"
            >
              Solscan <ExternalIcon className="h-3 w-3" />
            </a>
          </div>

          <div className="mt-6 border-t border-white/5 pt-5">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
              <p className="text-[0.65rem] font-bold uppercase tracking-[0.3em] text-gold-strong">
                Rewards payouts
              </p>
              {data.rewards.configured ? (
                <span className="text-[0.62rem] muted-text tabular-nums">
                  {formatNumber(data.rewards.poolUsed, 0)} / {formatNumber(data.rewards.poolCap, 0)} pts today
                  · {formatNumber(data.rewards.totalIssued, 0)} lifetime
                  {(data.rewards.pendingLiabilityMulo ?? 0) > 0 || (data.rewards.redeemedTotalMulo ?? 0) > 0 ? (
                    <>
                      {" "}· {formatNumber(data.rewards.pendingLiabilityMulo ?? 0, 0)} MULO pending
                      {" "}· {formatNumber(data.rewards.redeemedTotalMulo ?? 0, 0)} MULO redeemed
                    </>
                  ) : null}
                </span>
              ) : (
                <span className="text-[0.62rem] muted-text">Ledger opening soon</span>
              )}
            </div>

            {!data.rewards.configured && (
              <p className="text-[0.8rem] muted-text leading-relaxed">
                The points ledger is being provisioned — no points exist yet, so there is
                nothing to audit. Every payout will appear here the moment claiming opens.{" "}
                <Link href="/rewards" className="text-gold hover:text-gold-strong font-bold">
                  See the quests →
                </Link>
              </p>
            )}

            {data.rewards.configured && data.rewards.payouts.length === 0 && (
              <p className="text-[0.8rem] muted-text leading-relaxed">
                No payouts yet.{" "}
                <Link href="/rewards" className="text-gold hover:text-gold-strong font-bold">
                  Be the first →
                </Link>
              </p>
            )}

            {data.rewards.configured && data.rewards.payouts.length > 0 && (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <tbody>
                    {data.rewards.payouts.map((p, i) => (
                      <tr key={`${p.ts}-${p.wallet}-${i}`} className="border-b border-white/5 last:border-0">
                        <td className="py-2 pr-4 font-mono text-[0.75rem] text-foreground/90 whitespace-nowrap">
                          {shortenAddress(p.wallet)}
                        </td>
                        <td className="py-2 pr-4 text-[0.8rem] text-foreground/80">
                          {prettifyQuest(p.quest)}
                        </td>
                        <td className="py-2 pr-4 text-[0.8rem] font-bold text-gold tabular-nums whitespace-nowrap">
                          +{formatNumber(p.points, 0)}
                        </td>
                        <td className="py-2 text-right text-[0.7rem] muted-text tabular-nums whitespace-nowrap">
                          {new Date(p.ts).toLocaleDateString()}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            <p className="mt-3 text-[0.68rem] muted-text leading-relaxed">
              Points are off-chain and convert to treasury MULO only after graduation.
              They are not yield and not withdrawable until then.
            </p>
          </div>
        </>
      )}
    </section>
  );
}

function Stat({ label, value, sub }: { label: string; value: string; sub: string }) {
  return (
    <div className="p-3 rounded-xl bg-black/20 border border-white/5">
      <p className="muted-text text-[0.6rem] uppercase tracking-widest mb-1">{label}</p>
      <p className="text-base font-bold text-foreground tabular-nums truncate">{value}</p>
      <p className="text-[0.65rem] muted-text tabular-nums truncate">{sub}</p>
    </div>
  );
}
