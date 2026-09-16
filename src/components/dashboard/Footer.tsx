"use client";

import Link from "next/link";
import {
  SOCIAL_LINKS,
  EXPLORER_BASE_URL,
  MULO_MINT,
  INFRASTRUCTURE_ATTRIBUTION,
} from "@/lib/constants";
import { shortenAddress } from "@/lib/formatting";
import { CopyButton } from "@/components/ui/CopyButton";
import { MULOCOIN } from "@/lib/mulocoin";
import { ExternalIcon } from "@/components/ui/icons";

const LEGAL_LINKS = [
  { href: "/download", label: "Get the App" },
  { href: "/about", label: "About" },
  { href: "/terms", label: "Terms" },
  { href: "/privacy", label: "Privacy" },
  { href: "/risk-disclosure", label: "Risk Disclosure" },
  { href: "/rug-check", label: "Rug Check Guide" },
  { href: "/verify", label: "Verify Official" },
  { href: "/trust-receipt", label: "Trust Receipt" },
  { href: "/faq", label: "FAQ" },
  { href: "/contact", label: "Contact" },
] as const;

export function Footer() {
  const explorerUrl = `${EXPLORER_BASE_URL}/address/${MULO_MINT}`;
  return (
    <footer className="border-t border-white/5 bg-[#08080a]/60 px-4 md:px-8 py-8 pb-24 lg:pb-8">
      <div className="max-w-7xl mx-auto flex flex-col md:flex-row items-start justify-between gap-6 text-xs muted-text">
        <div>
          <div className="font-bold text-sm gold-gradient-text">
            MULOCOIN
          </div>
          <p className="mt-1">Built on Solana</p>
        </div>

        <div className="flex items-center gap-2">
          <span className="font-mono text-foreground/80">
            {shortenAddress(MULOCOIN.mint, 6)}
          </span>
          <CopyButton value={MULOCOIN.mint} label="Copy" />
        </div>

        <div className="flex items-center gap-4">
          {SOCIAL_LINKS.twitter && (
            <a
              href={SOCIAL_LINKS.twitter}
              target="_blank"
              rel="noopener noreferrer"
              className="hover:text-gold-strong transition-colors"
            >
              Twitter
            </a>
          )}
          {SOCIAL_LINKS.telegram && (
            <a
              href={SOCIAL_LINKS.telegram}
              target="_blank"
              rel="noopener noreferrer"
              className="hover:text-gold-strong transition-colors"
            >
              Telegram
            </a>
          )}
          {SOCIAL_LINKS.whatsapp && (
            <a
              href={SOCIAL_LINKS.whatsapp}
              target="_blank"
              rel="noopener noreferrer"
              className="hover:text-gold-strong transition-colors"
            >
              WhatsApp
            </a>
          )}
          {SOCIAL_LINKS.discord && (
            <a
              href={SOCIAL_LINKS.discord}
              target="_blank"
              rel="noopener noreferrer"
              className="hover:text-gold-strong transition-colors"
            >
              Discord
            </a>
          )}
          <a
            href={explorerUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 hover:text-gold-strong transition-colors"
          >
            Explorer <ExternalIcon className="h-3 w-3" />
          </a>
        </div>
      </div>

      <div className="max-w-7xl mx-auto mt-4 flex flex-wrap gap-x-4 gap-y-1 text-[0.65rem]">
        {LEGAL_LINKS.map((link) => (
          <Link
            key={link.href}
            href={link.href}
            className="muted-text hover:text-gold-strong transition-colors"
          >
            {link.label}
          </Link>
        ))}
      </div>

      <div className="max-w-7xl mx-auto mt-4 text-[0.65rem] muted-text border-t border-white/5 pt-4 flex flex-col gap-1">
        <p>
          BUILD 2026.09.11-K4 · &copy; 2026 MuloCoin.
        </p>
        {INFRASTRUCTURE_ATTRIBUTION.length > 0 && (
          <p>{INFRASTRUCTURE_ATTRIBUTION}</p>
        )}
      </div>
    </footer>
  );
}
