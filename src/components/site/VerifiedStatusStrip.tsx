import Link from "next/link";
import {
  fetchVerifiedSnapshot,
  type VerifiedSnapshot,
} from "@/services/site/verified";
import {
  formatSolShort,
  formatNumber,
  formatCompact,
} from "@/lib/formatting";
import { MULOCOIN } from "@/lib/mulocoin";
import { ShieldIcon, ExternalIcon } from "@/components/ui/icons";

function Fact({
  label,
  value,
  sub,
  strong = false,
}: {
  label: string;
  value: string;
  sub?: string;
  strong?: boolean;
}) {
  return (
    <div className="rounded-xl border border-white/5 bg-white/[0.03] px-3 py-2.5">
      <div
        className={`text-[0.58rem] font-bold uppercase tracking-widest muted-text`}
      >
        {label}
      </div>
      <div
        className={`mt-1 text-sm font-black tabular-nums leading-tight ${
          strong ? "text-gold" : "text-white"
        }`}
      >
        {value}
      </div>
      {sub && (
        <div className="mt-0.5 text-[0.6rem] muted-text leading-tight">{sub}</div>
      )}
    </div>
  );
}

function valueOr(v: string | null, fallback = "Live check"): string {
  return v === null ? fallback : v;
}

const EMPTY_SNAPSHOT: VerifiedSnapshot = {
  at: null,
  priceUsd: null,
  priceSol: null,
  curveSol: null,
  curveTarget: null,
  curvePct: null,
  mintAuthorityRenounced: null,
  freezeAuthorityNone: null,
  rugcheckScore: null,
  rugcheckRisks: null,
  concentrationPct: null,
  creatorPct: null,
  holderCount: null,
  confirmedTrades: null,
  tradingEnabled: null,
  supplyCirculating: null,
  supplyLocked: null,
  supplySymbol: null,
};

export async function VerifiedStatusStrip() {
  const s = (await fetchVerifiedSnapshot()) ?? EMPTY_SNAPSHOT;

  const verifiedAt =
    s.at !== null
      ? `Verified ${new Date(s.at).toLocaleTimeString()}`
      : "Verifying now";

  const priceUsd =
    s.priceUsd !== null
      ? `$${formatNumber(s.priceUsd, Math.abs(s.priceUsd) < 0.001 ? 8 : 6)}`
      : null;

  return (
    <section className="rounded-2xl border border-gold/30 bg-gradient-to-r from-gold/15 via-white/[0.03] to-gold/10 px-4 md:px-6 py-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <ShieldIcon className="h-4 w-4 text-gold" />
          <p className="text-[0.65rem] font-black uppercase tracking-[0.3em] text-gold">
            Live verified snapshot
          </p>
        </div>
        <div className="flex items-center gap-3 text-[0.62rem] muted-text">
          <span className="inline-flex items-center gap-1.5">
            <span
              className={`h-2 w-2 rounded-full ${
                s.tradingEnabled === true ? "bg-emerald-400" : "bg-amber-400"
              }`}
            />
            <span className="font-bold uppercase tracking-widest">
              {s.tradingEnabled === true
                ? "Trading live"
                : s.tradingEnabled === false
                  ? "Trading verifying"
                  : "Trading check pending"}
            </span>
          </span>
          <span className="tabular-nums">{verifiedAt}</span>
          <Link
            href="/status"
            className="inline-flex items-center gap-1 font-bold text-gold hover:text-gold-strong transition-colors"
          >
            Data Status <ExternalIcon className="h-3 w-3" />
          </Link>
        </div>
      </div>

      <div className="mt-3 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2">
        <Fact
          label="Price"
          value={valueOr(s.priceSol !== null ? formatSolShort(s.priceSol) : null)}
          sub={priceUsd ? `≈ ${priceUsd}` : "awaiting USD quote"}
        />
        <Fact
          label="Bonding Curve"
          value={valueOr(
            s.curveSol !== null && s.curveTarget !== null
              ? `${formatNumber(s.curveSol, 2)} / ${formatNumber(s.curveTarget, 0)} SOL`
              : null
          )}
          sub={
            s.curvePct !== null
              ? `${formatNumber(s.curvePct, 1)}% to graduation · real SOL raised`
              : "real SOL raised"
          }
          strong
        />
        <Fact
          label="Mint Authority"
          value={
            s.mintAuthorityRenounced === null
              ? "Live check"
              : s.mintAuthorityRenounced
                ? "Renounced"
                : "Set"
          }
          sub={
            s.mintAuthorityRenounced === true
              ? `verified on-chain · ${MULOCOIN.symbol}`
              : "checking on-chain"
          }
        />
        <Fact
          label="Freeze Authority"
          value={
            s.freezeAuthorityNone === null
              ? "Live check"
              : s.freezeAuthorityNone
                ? "None"
                : "Set"
          }
        />
        <Fact
          label="RugCheck"
          value={
            s.rugcheckScore !== null
              ? `${s.rugcheckScore}/100`
              : "Live check"
          }
          sub={
            s.rugcheckRisks !== null
              ? `${s.rugcheckRisks} risks`
              : "automated scan"
          }
          strong
        />
      </div>

      <p className="mt-2.5 break-all border-t border-white/5 pt-2.5 text-[0.62rem] muted-text">
        Official $MULO contract (Solana mint):{" "}
        <span className="font-mono text-foreground/80">{MULOCOIN.mint}</span>{" "}
        · Token-2022 · Fixed supply 1,000,000,000 · Fair launch on pump.fun —
        verify this exact address on Solscan before buying any $MULO.
      </p>

      <div className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-[0.62rem] muted-text">
        <span>
          <span className="font-bold text-foreground/80">Accounts:</span>{" "}
          {s.holderCount !== null
            ? `${formatCompact(s.holderCount)} tracked`
            : "live check"}
        </span>
        <span>
          <span className="font-bold text-foreground/80">Confirmed trades:</span>{" "}
          {s.confirmedTrades !== null
            ? `${formatCompact(s.confirmedTrades)}`
            : "live check"}
        </span>
        <span>
          <span className="font-bold text-foreground/80">
            Non-pool concentration:
          </span>{" "}
          {s.concentrationPct !== null
            ? `${formatNumber(s.concentrationPct, 2)}%`
            : "live check"}
        </span>
        <span className="ml-auto inline-flex items-center gap-3">
          <a
            href={`https://solscan.io/token/${MULOCOIN.mint}`}
            target="_blank"
            rel="noopener noreferrer"
            className="hover:text-gold transition-colors"
          >
            Solscan <ExternalIcon className="h-2.5 w-2.5 inline-block ml-0.5" />
          </a>
          <a
            href={`https://rugcheck.xyz/tokens/${MULOCOIN.mint}`}
            target="_blank"
            rel="noopener noreferrer"
            className="hover:text-gold transition-colors"
          >
            RugCheck <ExternalIcon className="h-2.5 w-2.5 inline-block ml-0.5" />
          </a>
        </span>
      </div>
    </section>
  );
}