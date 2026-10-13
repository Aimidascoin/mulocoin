"use client";

import Image from "next/image";
import { CommunityWidget } from "@/components/dashboard/CommunityWidget";
import { PriceAlertCard } from "@/components/dashboard/PriceAlertCard";
import { ShareSnapshotCard } from "@/components/community/ShareSnapshotCard";
import { GlassCard } from "@/components/ui/GlassCard";
import { Button } from "@/components/ui/Button";
import { TokenLogo } from "@/components/ui/TokenLogo";
import { useToast } from "@/components/ui/toast";
import { ExternalIcon } from "@/components/ui/icons";
import { SOCIAL_LINKS, MULO_MINT } from "@/lib/constants";

const SHARE_TEXT = "MuloCoin — $MULO: The community-driven digital asset on Solana Mainnet Beta.";

const EXPLORER_URL = `https://explorer.solana.com/address/${MULO_MINT}`;

export function CommunityPageClient() {
  const { notify } = useToast();

  async function share() {
    const url = typeof window !== "undefined" ? window.location.href : "";
    if (typeof navigator !== "undefined" && navigator.share) {
      try {
        await navigator.share({ title: "MuloCoin", text: SHARE_TEXT, url });
        return;
      } catch {
      }
    }
    try {
      await navigator.clipboard.writeText(`${SHARE_TEXT}\n${url}`);
      notify({
        title: "Copied ✓",
        message: "MuloCoin community link copied to clipboard.",
        variant: "success",
      });
    } catch {
      notify({
        title: "Share unavailable",
        message: "Copy the page URL from your browser to share.",
        variant: "warning",
      });
    }
  }

  const socials = [
    { key: "twitter", label: "Twitter", href: SOCIAL_LINKS.twitter },
    { key: "telegram", label: "Telegram", href: SOCIAL_LINKS.telegram },
    { key: "whatsapp", label: "WhatsApp", href: SOCIAL_LINKS.whatsapp },
    { key: "discord", label: "Discord", href: SOCIAL_LINKS.discord },
  ];

  const configured = socials.filter((s) => s.href);

  return (
    <div className="space-y-6">
      <GlassCard className="relative overflow-hidden text-center py-12 md:py-16">
        <div className="showcase-light absolute inset-0" aria-hidden />
        <div className="relative flex flex-col items-center gap-4">
          <TokenLogo size={88} className="w-auto h-auto" />
          <div>
            <h1 className="text-4xl md:text-5xl font-black gold-gradient-text leading-none">
              MuloCoin
            </h1>
            <p className="gold-text font-semibold mt-2">$MULO</p>
          </div>
          <p className="text-sm muted-text max-w-xl leading-relaxed md:text-base">
            The community-driven digital asset on Solana Mainnet Beta.
          </p>
          <div className="relative mt-2">
            <div
              className="absolute -inset-3 rounded-full bg-gold/10 blur-2xl"
              aria-hidden
            />
            <Image
              src="/branding/mulocoin-community-coin.jpg"
              alt="MuloCoin community"
              width={1254}
              height={1254}
              className="relative h-52 w-52 rounded-full border border-gold/25 object-contain"
            />
          </div>
          <Button variant="gold" size="lg" className="mt-2" onClick={share}>
            Share MuloCoin
          </Button>
        </div>
      </GlassCard>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5 items-start">
        <div className="lg:col-span-2">
          <CommunityWidget />
        </div>
        <div className="lg:col-span-1">
          <PriceAlertCard />
        </div>
      </div>

      <ShareSnapshotCard />

      <GlassCard>
        <h2 className="text-sm font-bold uppercase tracking-widest mb-1">
          Follow MuloCoin
        </h2>
        <p className="text-xs muted-text mb-4">
          Keep up with the community on your favorite platform.
        </p>
        <div className="flex flex-wrap gap-3">
          {socials.map((social) =>
            social.href ? (
              <a
                key={social.key}
                href={social.href}
                target="_blank"
                rel="noopener noreferrer"
                className="btn btn-ghost"
              >
                {social.label}
              </a>
            ) : (
              <button
                key={social.key}
                type="button"
                disabled
                aria-disabled="true"
                className="btn btn-ghost opacity-50 cursor-not-allowed"
              >
                {social.label}
              </button>
            )
          )}
          {configured.length === 0 && (
            <p className="text-xs muted-text w-full">
              Set NEXT_PUBLIC_TWITTER_URL / NEXT_PUBLIC_TELEGRAM_URL / NEXT_PUBLIC_DISCORD_URL / NEXT_PUBLIC_WHATSAPP_URL to enable.
            </p>
          )}
          <a
            href={EXPLORER_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="btn btn-ghost"
          >
            Explorer <ExternalIcon className="h-4 w-4" />
          </a>
        </div>
      </GlassCard>
    </div>
  );
}