"use client";

import { useState } from "react";
import { MULOCOIN, MULO_BONDING_CURVE } from "@/lib/mulocoin";
import { shortenAddress } from "@/lib/formatting";
import { CopyButton } from "@/components/ui/CopyButton";
import {
  ShieldIcon,
  ExternalIcon,
  ChevronIcon,
} from "@/components/ui/icons";

const CORE_LINKS = [
  {
    label: "Solana Explorer",
    href: `https://explorer.solana.com/address/${MULOCOIN.mint}`,
  },
  {
    label: "Solscan",
    href: `https://solscan.io/token/${MULOCOIN.mint}`,
  },
  { label: "pump.fun", href: `https://pump.fun/coin/${MULOCOIN.mint}` },
  { label: "Jupiter", href: `https://jup.ag/swap/SOL-${MULOCOIN.mint}` },
  { label: "DexScreener", href: `https://dexscreener.com/solana/${MULOCOIN.mint}` },
  { label: "RugCheck", href: `https://rugcheck.xyz/tokens/${MULOCOIN.mint}` },
];

const MORE_LINKS = [
  {
    label: "Birdeye",
    href: `https://birdeye.so/solana/token/${MULOCOIN.mint}?tab=trades&trades_layout=table`,
  },
  { label: "GMGN", href: `https://gmgn.ai/sol/token/${MULOCOIN.mint}` },
  {
    label: "BubbleMaps",
    href: `https://bubblemaps.io/solana/token/${MULOCOIN.mint}`,
  },
  {
    label: "Honeypot Check",
    href: `https://honeypot.is/Solana/${MULOCOIN.mint}`,
  },
  {
    label: "GeckoTerminal",
    href: `https://www.geckoterminal.com/solana/pools/${MULO_BONDING_CURVE}`,
  },
  {
    label: "DexTools",
    href: `https://www.dextools.io/app/solana/pair-explorer/${MULOCOIN.mint}`,
  },
  {
    label: "Photon",
    href: `https://photon-sol.tinyastro.io/en/lp/${MULO_BONDING_CURVE}`,
  },
  {
    label: "Padre",
    href: `https://trade.padre.gg/trade/solana/${MULO_BONDING_CURVE}`,
  },
];

export function VerifyStrip() {
  const [showMore, setShowMore] = useState(false);

  return (
    <div className="glass-card relative flex flex-wrap items-center gap-x-5 gap-y-3 px-4 py-3.5">
      <div className="flex items-center gap-2.5">
        <ShieldIcon className="h-5 w-5 text-emerald-400" />
        <span className="text-xs font-bold uppercase tracking-widest text-emerald-400">
          Verified on-chain
        </span>
      </div>
      <div className="flex items-center gap-2 min-w-0">
        <span className="font-mono text-xs muted-text truncate">
          {shortenAddress(MULOCOIN.mint, 5)}
        </span>
        <CopyButton value={MULOCOIN.mint} label="Copy mint" className="shrink-0" />
      </div>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
        {CORE_LINKS.map((link) => (
          <a
            key={link.label}
            href={link.href}
            target="_blank"
            rel="noopener noreferrer"
            className="group inline-flex items-center gap-1 text-[0.7rem] font-semibold muted-text transition-colors hover:text-gold-strong"
          >
            {link.label}
            <ExternalIcon className="h-3 w-3 transition-colors group-hover:text-gold-strong" />
          </a>
        ))}
      </div>

      <div className="relative">
        <button
          type="button"
          onClick={() => setShowMore((v) => !v)}
          aria-expanded={showMore}
          className="group inline-flex items-center gap-1 text-[0.7rem] font-semibold muted-text transition-colors hover:text-gold-strong"
        >
          More trackers
          <ChevronIcon
            className={`h-3 w-3 transition-transform ${showMore ? "rotate-180" : ""}`}
          />
        </button>

        {showMore && (
          <>
            <div
              className="fixed inset-0 z-20"
              onClick={() => setShowMore(false)}
              aria-hidden
            />
            <div className="glass-card absolute right-0 top-full z-30 mt-2 grid w-56 gap-1 p-2">
              <p className="px-2 pt-1 text-[0.6rem] font-bold uppercase tracking-widest muted-text">
                Track &amp; verify
              </p>
              {MORE_LINKS.map((link) => (
                <a
                  key={link.label}
                  href={link.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => setShowMore(false)}
                  className="group inline-flex items-center justify-between rounded-lg px-2 py-1.5 text-xs font-semibold muted-text transition-colors hover:bg-white/[0.04] hover:text-gold-strong"
                >
                  {link.label}
                  <ExternalIcon className="h-3 w-3" />
                </a>
              ))}
            </div>
          </>
        )}
      </div>

      <span className="ml-auto hidden max-w-xs truncate text-[0.62rem] muted-text md:block">
        Every figure links to its live on-chain source — tap the links to verify.
      </span>
    </div>
  );
}