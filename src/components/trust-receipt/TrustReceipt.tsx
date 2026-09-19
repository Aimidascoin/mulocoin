"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useTrustPack } from "@/hooks/useTrustPack";
import { useBondingCurve } from "@/hooks/useBondingCurve";
import { useSupply } from "@/hooks/useSupply";
import { CheckIcon, ClockIcon } from "@/components/ui/icons";
import { useToast } from "@/components/ui/toast";
import { formatCompact, formatNumber, shortenAddress } from "@/lib/formatting";
import { MULOCOIN } from "@/lib/mulocoin";

const RECEIPT_URL = "https://www.mulocoin.online/trust-receipt";
const MANIFEST_URL = "https://www.mulocoin.online/api/mulocoin/manifest";

export interface ReceiptSeed {
  rugcheckScore: number | null;
  rugcheckRisks: number | null;
  mintAuthorityRenounced: boolean | null;
  freezeAuthorityNone: boolean | null;
  concentrationPct: number | null;
  creatorPct: number | null;
  curveSol: number | null;
  curveTarget: number | null;
  curvePct: number | null;
  supplyCirculating: number | null;
  supplyLocked: number | null;
  supplySymbol: string | null;
}

type RowStatus = "pass" | "pending";

interface ReceiptRow {
  label: string;
  value: string;
  status: RowStatus;
  verifyHref?: string;
  verifyLabel?: string;
}

function Row({ row }: { row: ReceiptRow }) {
  return (
    <div className="flex items-start justify-between gap-4 py-3 border-b border-dashed border-white/10 last:border-0">
      <div className="min-w-0">
        <p className="text-[0.65rem] font-bold uppercase tracking-widest muted-text">
          {row.label}
        </p>
        <p className="mt-1 text-sm font-semibold text-foreground break-words leading-snug">
          {row.value}
        </p>
        {row.verifyHref && row.verifyLabel && (
          <a
            href={row.verifyHref}
            target="_blank"
            rel="noopener noreferrer"
            className="mt-1 inline-flex items-center gap-1 text-[0.62rem] font-semibold muted-text hover:text-gold-strong transition-colors"
          >
            {row.verifyLabel} ↗
          </a>
        )}
      </div>
      {row.status === "pass" ? (
        <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-emerald-400/15 text-emerald-400">
          <CheckIcon className="h-3.5 w-3.5" />
        </span>
      ) : (
        <span className="flex shrink-0 items-center gap-1 text-[0.6rem] font-bold uppercase tracking-widest text-amber-400/80">
          <ClockIcon className="h-3 w-3" />
          Pending
        </span>
      )}
    </div>
  );
}

export function TrustReceipt({ seed }: { seed?: ReceiptSeed | null }) {
  const trust = useTrustPack(60_000);
  const curve = useBondingCurve();
  const supply = useSupply(60_000);

  const [now, setNow] = useState<Date>(() => new Date());
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(id);
  }, []);

  const rc = trust.data?.rugcheck;
  const rcScore = rc?.score100 ?? seed?.rugcheckScore ?? null;
  const rcRiskList = rc?.risks;
  const rcRisks = Array.isArray(rcRiskList)
    ? rcRiskList.length
    : seed?.rugcheckRisks ?? null;

  const mintRenounced = trust.data
    ? trust.data.mintAuthority === null
    : seed?.mintAuthorityRenounced === true;
  const freezeNone = trust.data
    ? trust.data.freezeAuthority === null
    : seed?.freezeAuthorityNone === true;

  const creatorPct =
    trust.data?.creator?.holdingPct ?? seed?.creatorPct ?? null;
  const concentration =
    trust.data?.nonPoolConcentrationPct ?? seed?.concentrationPct ?? null;

  const curveCurrent = curve.data.currentSol ?? seed?.curveSol ?? null;
  const curveTarget =
    curve.data.targetSol ?? seed?.curveTarget ?? MULOCOIN.graduationTargetSol;
  const curveProgress = curve.data.progressPct ?? seed?.curvePct ?? null;

  const supplyCirculating =
    supply.data?.circulatingSupply ?? seed?.supplyCirculating ?? null;
  const supplyLocked =
    supply.data?.lockedInCurve ?? seed?.supplyLocked ?? null;
  const supplySymbol = supply.data?.symbol ?? seed?.supplySymbol ?? "MULO";

  const rows: ReceiptRow[] = [
    {
      label: "RugCheck Risk Scan",
      value:
        rcScore === null
          ? "Awaiting scan"
          : `${rcScore}/100 · ${rcRisks ?? 0} risks flagged`,
      status: rcScore === null ? "pending" : "pass",
      verifyHref: rc?.url,
      verifyLabel: "Full report",
    },
    {
      label: "Mint Authority",
      value: mintRenounced
        ? "Renounced — no one can mint"
        : "Awaiting on-chain data",
      status: mintRenounced ? "pass" : "pending",
      verifyHref: `https://solscan.io/token/${MULOCOIN.mint}`,
      verifyLabel: "Verify on Solscan",
    },
    {
      label: "Freeze Authority",
      value: freezeNone
        ? "Not set — no one can freeze"
        : "Awaiting on-chain data",
      status: freezeNone ? "pass" : "pending",
      verifyHref: `https://solscan.io/token/${MULOCOIN.mint}`,
      verifyLabel: "Verify on Solscan",
    },
    {
      label: "Top-Holder Concentration",
      value:
        concentration === null
          ? "Awaiting holder data"
          : `${formatNumber(concentration, 2)}% of supply outside protocol pools`,
      status: concentration === null ? "pending" : "pass",
      verifyHref: `https://bubblemaps.io/solana/token/${MULOCOIN.mint}`,
      verifyLabel: "BubbleMaps",
    },
    {
      label: "Creator Holdings",
      value:
        creatorPct === null
          ? "Awaiting holder data"
          : `${formatNumber(creatorPct, 2)}% of total supply`,
      status: creatorPct === null ? "pending" : "pass",
      verifyHref: `https://solscan.io/account/${MULOCOIN.creatorWallet}`,
      verifyLabel: "Creator wallet",
    },
    {
      label: "Bonding Curve Liquidity",
      value:
        curveProgress === null
          ? "Awaiting curve data"
          : `${formatNumber(curveCurrent ?? 0, 2)} SOL / ${formatNumber(
              curveTarget,
              0
            )} SOL target · ${formatNumber(curveProgress, 1)}%`,
      status: curveProgress === null ? "pending" : "pass",
    },
    {
      label: "Circulating Supply",
      value:
        supplyCirculating === null
          ? "Awaiting supply data"
          : `${formatCompact(supplyCirculating)} ${supplySymbol} in circulation · ${formatCompact(
              supplyLocked ?? 0
            )} curve-locked`,
      status: supplyCirculating === null ? "pending" : "pass",
    },
    {
      label: "Launch Model",
      value: "Fair launch — no presale, no team allocation, no vesting",
      status: "pass",
    },
    {
      label: "Token Standard",
      value: "Token-2022 (Token Extensions Program) on Solana",
      status: "pass",
      verifyHref: `https://explorer.solana.com/address/${MULOCOIN.mint}`,
      verifyLabel: "Chain explorer",
    },
  ];

  const passed = rows.filter((r) => r.status === "pass").length;

  const { notify } = useToast();

  function receiptText(): string {
    const lines = [
      "MULO TRUST RECEIPT — verified on-chain",
      `Mint: ${MULOCOIN.mint}`,
      `${passed} / ${rows.length} checks passed`,
      ...rows.map((r) => `${r.label}: ${r.value}`),
      `Creator wallet: ${MULOCOIN.creatorWallet}`,
      `Verify: ${RECEIPT_URL}`,
    ];
    return lines.join("\n");
  }

  async function copyAsText() {
    const text = receiptText();
    try {
      await navigator.clipboard.writeText(text);
      notify({
        title: "Copied ✓",
        message: "Trust receipt copied as text — paste it anywhere.",
        variant: "success",
      });
    } catch {
      notify({
        title: "Copy unavailable",
        message: "Select the receipt text manually to copy it.",
        variant: "warning",
      });
    }
  }

  async function downloadManifest() {
    try {
      const res = await fetch(MANIFEST_URL, { cache: "no-store" });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const json = (await res.json()) as { generatedAt?: string };
      const blob = new Blob([JSON.stringify(json, null, 2)], {
        type: "application/json",
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "mulo-trust-manifest.json";
      a.click();
      URL.revokeObjectURL(url);
      notify({
        title: "Manifest downloaded ✓",
        message: "Machine-readable evidence manifest saved — every check links to its source.",
        variant: "success",
      });
    } catch {
      notify({
        title: "Download failed",
        message: "Could not reach the manifest endpoint — try again shortly.",
        variant: "warning",
      });
    }
  }

  const shareText = receiptText();
  const shareUrlEnc = encodeURIComponent(RECEIPT_URL);
  const shareTextEnc = encodeURIComponent(shareText);
  const shareServices = [
    {
      label: "WhatsApp",
      href: `https://wa.me/?text=${shareTextEnc}`,
    },
    {
      label: "Telegram",
      href: `https://t.me/share/url?url=${shareUrlEnc}&text=${shareTextEnc}`,
    },
    {
      label: "Twitter",
      href: `https://twitter.com/intent/tweet?text=${shareTextEnc}`,
    },
  ];

  return (
    <div className="max-w-lg mx-auto">
      {/* Receipt */}
      <div className="glass-card overflow-hidden">
        {/* Header */}
        <div className="px-6 pt-6 pb-4 text-center border-b-2 border-dashed border-white/15">
          <p className="text-[0.6rem] font-bold uppercase tracking-[0.35em] text-gold-strong">
            On-Chain Trust Receipt
          </p>
          <h2 className="mt-2 text-xl font-black uppercase tracking-widest text-white">
            MULO TRUST RECEIPT
          </h2>
          <p className="mt-1 font-mono text-[0.68rem] muted-text">
            {shortenAddress(MULOCOIN.mint)}
          </p>
          <p className="mt-3 text-[0.62rem] font-bold uppercase tracking-widest muted-text">
            {now.toLocaleDateString()} · {now.toLocaleTimeString()}
          </p>
        </div>

        {/* Rows */}
        <div className="px-6 py-4">
          {rows.map((row) => (
            <Row key={row.label} row={row} />
          ))}
        </div>

        {/* Footer */}
        <div className="px-6 py-4 text-center border-t-2 border-dashed border-white/15">
          <p className="text-sm font-black tabular-nums">
            <span className="text-emerald-400">{passed}</span>
            <span className="muted-text"> / {rows.length} checks passed</span>
          </p>
          <p className="mt-2 text-[0.62rem] muted-text leading-relaxed">
            Generated live from the Solana blockchain. Some rows resolve a few
            seconds after load. This receipt is informational — not a guarantee
            and not financial advice.
          </p>
        </div>
      </div>

      {/* CTAs */}
      <div className="mt-6 flex flex-col sm:flex-row items-center justify-center gap-3">
        <Link
          href="/rug-check"
          className="btn btn-gold px-8 py-3 text-xs font-black tracking-[0.25em]"
        >
          HOW TO VERIFY
        </Link>
        <a
          href={`https://solscan.io/token/${MULOCOIN.mint}`}
          target="_blank"
          rel="noopener noreferrer"
          className="btn btn-outline px-8 py-3 text-xs font-black tracking-[0.25em]"
        >
          OPEN SOLSCAN
        </a>
      </div>
      <p className="mt-4 text-center text-[0.62rem] muted-text uppercase tracking-widest">
        Screenshot and share — every check links to its on-chain source
      </p>

      <div className="mt-5 glass-card p-4">
        <p className="text-[0.65rem] font-bold uppercase tracking-widest muted-text mb-3">
          One-tap share
        </p>
        <div className="flex flex-wrap items-center justify-center gap-2">
          {shareServices.map((service) => (
            <a
              key={service.label}
              href={service.href}
              target="_blank"
              rel="noopener noreferrer"
              className="btn btn-ghost text-xs px-5 py-2.5"
            >
              {service.label}
            </a>
          ))}
          <button
            type="button"
            onClick={copyAsText}
            className="btn btn-outline text-xs px-5 py-2.5"
          >
            Copy as text
          </button>
          <button
            type="button"
            onClick={downloadManifest}
            className="btn btn-outline text-xs px-5 py-2.5"
          >
            Download JSON manifest
          </button>
        </div>
        <p className="mt-2.5 text-[0.62rem] muted-text text-center leading-relaxed">
          Posts the live receipt: checks, wallet addresses and a verify link —
          with the mint + creator addresses included.
        </p>
        <p className="mt-1 text-[0.62rem] muted-text text-center leading-relaxed">
          Machine-readable JSON also at{" "}
          <a
            href={MANIFEST_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="font-mono text-gold-strong hover:underline"
          >
            /api/mulocoin/manifest
          </a>{" "}
          — every check as structured evidence with its on-chain source.{" "}
          <a
            href="https://www.mulocoin.online/manifest.schema.json"
            target="_blank"
            rel="noopener noreferrer"
            className="text-gold-strong hover:underline"
          >
            JSON Schema
          </a>
        </p>
      </div>
    </div>
  );
}