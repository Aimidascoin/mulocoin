"use client";

import Image from "next/image";
import Link from "next/link";
import { Button } from "@/components/ui/Button";
import { StatCard } from "@/components/ui/StatCard";
import { AnimatedNumber } from "@/components/ui/AnimatedNumber";
import { FlashValue } from "@/components/ui/FlashValue";
import { useMarketData } from "@/hooks/useMarketData";
import { useBondingCurve } from "@/hooks/useBondingCurve";
import { useHolders } from "@/hooks/useHolders";
import { useTrustPack } from "@/hooks/useTrustPack";
import { ShieldIcon, ExternalIcon, WhatsAppIcon } from "@/components/ui/icons";
import { DownloadAppButton } from "@/components/dashboard/DownloadAppButton";
import { MULOCOIN } from "@/lib/mulocoin";
import { SOCIAL_LINKS } from "@/lib/constants";
import {
  formatSolShort,
  formatNumber,
  formatCompact,
} from "@/lib/formatting";

export function Hero() {
  const { data: market } = useMarketData();
  const { data: curve } = useBondingCurve();
  const { data: holders } = useHolders();
  const { data: trust } = useTrustPack();

  const priceReady = market.status === "ready" && market.priceUsd !== null;
  const sourceLabel =
    market.source === "pumpfun"
      ? "Live · bonding curve"
      : market.source === "jupiter"
        ? "Live · Jupiter"
        : "Awaiting verified price";

  const mintRenounced = trust?.mintAuthority === null;
  const mintSet = trust != null && trust.mintAuthority !== null;
  const freezeNone = trust?.freezeAuthority === null;
  const freezeSet = trust != null && trust.freezeAuthority !== null;
  const rugcheckScore = trust?.rugcheck?.score100 ?? null;
  const solscanUrl = `https://solscan.io/token/${MULOCOIN.mint}`;

  return (
    <section className="relative overflow-hidden rounded-2xl border border-white/5 bg-[#08080a]">
      <div className="relative">
        <Image
          src="/branding/image7-two.jpg"
          alt="MuloCoin — Gold in the Digital Age"
          width={1500}
          height={500}
          priority
          sizes="100vw"
          className="h-auto w-full object-contain"
        />
        <div
          className="absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-[#08080a] to-transparent"
          aria-hidden
        />
      </div>

      <div className="relative px-5 pt-6 md:px-8 md:pt-8">
        <div className="max-w-3xl">
          <p className="text-[0.65rem] font-bold uppercase tracking-[0.35em] text-gold-strong">
            Solana · Fair Launch · Community-Owned
          </p>
          <h1 className="mt-4 text-4xl font-black leading-[1.05] tracking-tight text-white md:text-6xl gold-animated">
            GOLD IN THE DIGITAL AGE
          </h1>
          <p className="mt-5 max-w-xl text-sm leading-relaxed text-white/75 md:text-base">
            MuloCoin ($MULO) is a community-owned digital asset launched fair on
            Solana&apos;s bonding curve — no presale, no team allocation. Every
            number below is live and on-chain: price, curve progress, holders and
            trades.
          </p>
          <div className="mt-7 flex flex-wrap items-center gap-3">
            <Link href="/trade">
              <Button variant="gold" size="lg">
                Trade MULO
              </Button>
            </Link>
            <Link href="/analytics">
              <Button variant="ghost" size="lg">
                View Analytics
              </Button>
            </Link>
            <Link href="/#why-mulo">
              <Button variant="ghost" size="lg">
                Why MULO?
              </Button>
            </Link>
            <DownloadAppButton size="lg" />
            {SOCIAL_LINKS.whatsapp && (
              <a
                href={SOCIAL_LINKS.whatsapp}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-400 hover:text-gold-strong transition-colors"
              >
                <WhatsAppIcon className="h-3.5 w-3.5" />
                Have a question? Ask us on WhatsApp
              </a>
            )}
          </div>
        </div>

        <div className="mt-9 grid grid-cols-2 gap-3 lg:grid-cols-4">
          <StatCard
            compact
            accent
            label="Price (USD)"
            value={
              priceReady && market.priceUsd !== null ? (
                <FlashValue value={market.priceUsd}>
                  <AnimatedNumber
                    value={market.priceUsd}
                    format={(v) => `$${formatNumber(v, 6)}`}
                  />
                </FlashValue>
              ) : (
                "$--"
              )
            }
            sub={sourceLabel}
          />
          <StatCard
            compact
            label="Price (SOL)"
            value={
              <AnimatedNumber
                value={market.priceSol}
                format={(v) => formatSolShort(v)}
              />
            }
            sub={market.priceSol !== null ? "Live" : "Awaiting"}
          />
          <StatCard
            compact
            accent
            label="Curve Progress"
            value={
              <AnimatedNumber
                value={curve.progressPct}
                format={(v) => `${formatNumber(v, 1)}%`}
              />
            }
            sub="of 85 SOL graduation target"
          />
          <StatCard
            compact
            label="Holders"
            value={
              <AnimatedNumber
                value={holders.holderCount}
                format={(v) => formatCompact(v)}
              />
            }
            sub={holders.status === "ready" ? "On-chain" : "Awaiting"}
          />
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-white/5 pt-3 text-[0.68rem] muted-text">
          <a
            href={`https://rugcheck.xyz/tokens/${MULOCOIN.mint}`}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 font-semibold text-emerald-400 hover:text-gold-strong"
          >
            <ShieldIcon className="h-3.5 w-3.5" />
            RugCheck {rugcheckScore !== null ? `${rugcheckScore}/100` : "--"}
          </a>
          <a
            href={solscanUrl}
            target="_blank"
            rel="noopener noreferrer"
            className={`inline-flex items-center gap-1 hover:text-gold-strong ${
              mintSet ? "text-amber-400" : ""
            }`}
          >
            {mintRenounced
              ? "Mint authority renounced"
              : mintSet
                ? "Mint authority is set — verify"
                : "Mint authority — verifying"}
            <ExternalIcon className="h-3 w-3" />
          </a>
          <a
            href={solscanUrl}
            target="_blank"
            rel="noopener noreferrer"
            className={`inline-flex items-center gap-1 hover:text-gold-strong ${
              freezeSet ? "text-amber-400" : ""
            }`}
          >
            {freezeNone
              ? "No freeze authority"
              : freezeSet
                ? "Freeze authority is set — verify"
                : "Freeze authority — verifying"}
            <ExternalIcon className="h-3 w-3" />
          </a>
          {SOCIAL_LINKS.whatsapp && (
            <a
              href={SOCIAL_LINKS.whatsapp}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 font-semibold text-emerald-400 hover:text-gold-strong"
            >
              <WhatsAppIcon className="h-3.5 w-3.5" />
              Chat on WhatsApp
            </a>
          )}
        </div>
      </div>
    </section>
  );
}