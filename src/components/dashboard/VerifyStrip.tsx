"use client";

import { MULOCOIN } from "@/lib/mulocoin";
import { shortenAddress } from "@/lib/formatting";
import { CopyButton } from "@/components/ui/CopyButton";
import { ShieldIcon, ExternalIcon } from "@/components/ui/icons";

const LINKS = [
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
  {
    label: "DexScreener",
    href: `https://dexscreener.com/solana/${MULOCOIN.mint}`,
  },
];

export function VerifyStrip() {
  return (
    <div className="glass-card flex flex-wrap items-center gap-x-5 gap-y-3 px-4 py-3.5">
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
        {LINKS.map((link) => (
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
    </div>
  );
}