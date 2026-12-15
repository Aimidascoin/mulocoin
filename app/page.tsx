import type { Metadata } from "next";
import Link from "next/link";
import { buildPageMetadata } from "@/lib/seo";
import { JsonLd } from "@/components/seo/JsonLd";
import { Hero } from "@/components/dashboard/Hero";
import { VerifiedStatusStrip } from "@/components/site/VerifiedStatusStrip";
import { WalletBalanceCard } from "@/components/dashboard/WalletBalanceCard";
import { VerifyStrip } from "@/components/dashboard/VerifyStrip";
import { QUESTS } from "@/lib/rewards/quests";
import { fetchVerifiedSnapshot } from "@/services/site/verified";
import { fetchTopHolders } from "@/services/mulocoin/holders";
import { fetchRecentTrades } from "@/services/trades/feed";
import { fetchPumpfunStats } from "@/services/mulocoin/pumpstats";
import { WhyMuloSection } from "@/components/dashboard/WhyMuloSection";
import { PumpfunStats } from "@/components/dashboard/PumpfunStats";
import { TokenCard } from "@/components/dashboard/TokenCard";
import { BondingCurveCard } from "@/components/dashboard/BondingCurveCard";
import { GraduationAlertCard } from "@/components/dashboard/GraduationAlertCard";
import { MuloValueExplainer } from "@/components/dashboard/MuloValueExplainer";
import { AntiRugCard } from "@/components/dashboard/AntiRugCard";
import { TrustReceiptCard } from "@/components/dashboard/TrustReceiptCard";
import { ThirdPartyRiskCard } from "@/components/dashboard/ThirdPartyRiskCard";
import { CreatorEarningsCard } from "@/components/dashboard/CreatorEarningsCard";
import { BuybackVaultCard } from "@/components/dashboard/BuybackVaultCard";
import { RecentTradesWidget } from "@/components/dashboard/RecentTradesWidget";
import { WhaleAlertsWidget } from "@/components/dashboard/WhaleAlertsWidget";
import { PriceAlertCard } from "@/components/dashboard/PriceAlertCard";
import { CommunityWidget } from "@/components/dashboard/CommunityWidget";
import { HoldersWidget } from "@/components/dashboard/HoldersWidget";
import { MuvaLaunchCard } from "@/components/muva/MuvaLaunchCard";
import { RoadmapSection } from "@/components/dashboard/RoadmapSection";

export const metadata: Metadata = buildPageMetadata({
  title: "MuloCoin (MULO) | Solana Digital Token – Official Website",
  description:
    "MuloCoin ($MULO) is a community-driven digital token built on Solana. Explore live blockchain data, tokenomics, trading information, community updates and the official MULO token verification page.",
  path: "/",
  keywords: [
    "MuloCoin",
    "MULO token",
    "MuloCoin Solana",
    "MULO official website",
    "MuloCoin tokenomics",
    "MULO dashboard",
    "MULO contract address",
    "Solana digital token",
  ],
});

// Server-rendered trust snapshot (see VerifiedStatusStrip): real values in
// the initial HTML for crawlers/AI search. Force-dynamic (like /trust-receipt)
// because ISR background regeneration of this heavy page kept serving a
// stale generation; the snapshot service still caches 45s in-process.
export const dynamic = "force-dynamic";

export default async function HomePage() {
  const [snapshot, holdersSeed, tradesSeed, pumpstatsSeed] = await Promise.all([
    fetchVerifiedSnapshot(),
    fetchTopHolders().catch(() => null),
    fetchRecentTrades().catch(() => null),
    fetchPumpfunStats().catch(() => null),
  ]);
  return (
    <div className="space-y-3">
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "WebPage",
          name: "MuloCoin (MULO) | Solana Digital Token – Official Website",
          url: "https://www.mulocoin.online/",
          isPartOf: { "@type": "WebSite", name: "MuloCoin", url: "https://www.mulocoin.online/" },
        }}
        id="homepage-webpage-jsonld"
      />
      <Hero
        initial={{
          priceUsd: snapshot?.priceUsd ?? null,
          priceSol: snapshot?.priceSol ?? null,
          curvePct: snapshot?.curvePct ?? null,
          holderCount: snapshot?.holderCount ?? null,
          rugcheckScore: snapshot?.rugcheckScore ?? null,
        }}
      />
      <VerifiedStatusStrip />
      <WalletBalanceCard />
      <VerifyStrip />
      <section className="glass-card px-4 py-3.5 md:px-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-[0.65rem] font-black uppercase tracking-[0.3em] text-gold">
            Earn rewards points
          </p>
          <Link
            href="/rewards"
            className="text-xs font-bold text-gold-strong hover:underline"
          >
            Open rewards terminal →
          </Link>
        </div>
        <div className="mt-2 flex flex-wrap gap-x-5 gap-y-1.5 text-xs muted-text">
          {QUESTS.map((quest) => (
            <span key={quest.id}>
              <span className="font-semibold text-foreground/90">
                {quest.title}
              </span>{" "}
              · {quest.points} pts
              {quest.frequency === "daily" ? "/day" : " (once)"}
            </span>
          ))}
        </div>
        <p className="mt-1.5 text-[0.65rem] leading-relaxed muted-text">
          Points are redeemable for $MULO after graduation; caps apply
          (500 pts/wallet/day, 10,000 pts/day pool). Buying through the
          public curve is the only way in — no presale, no team allocation.
        </p>
      </section>
      <WhyMuloSection />

      <PumpfunStats
        initial={pumpstatsSeed?.status === "unavailable" ? null : pumpstatsSeed}
      />

      <MuvaLaunchCard />

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
        <BondingCurveCard />
        <AntiRugCard />
      </div>

      <GraduationAlertCard />

      <MuloValueExplainer />

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
        <TrustReceiptCard />
        <ThirdPartyRiskCard />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-3">
        <div className="lg:col-span-1 space-y-3">
          <TokenCard />
        </div>
        <div className="lg:col-span-1 space-y-3">
          <CreatorEarningsCard />
          <BuybackVaultCard />
        </div>
        <div className="lg:col-span-1 space-y-3">
          <PriceAlertCard />
          <CommunityWidget />
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-3">
        <div className="lg:col-span-2">
          <RecentTradesWidget initial={tradesSeed} />
        </div>
        <div className="lg:col-span-1">
          <WhaleAlertsWidget />
        </div>
      </div>

      <HoldersWidget initial={holdersSeed} />

      <section className="rounded-2xl border border-gold/25 bg-gradient-to-r from-gold/10 via-transparent to-gold/10 px-6 md:px-10 py-8 flex flex-col md:flex-row items-center justify-between gap-5 text-center md:text-left">
        <div>
          <p className="text-[0.65rem] font-bold uppercase tracking-[0.35em] text-gold-strong">
            Proof, not promises
          </p>
          <p className="mt-2 text-xl md:text-2xl font-black uppercase tracking-wide text-white leading-tight">
            Verified on-chain. Ready to share.
          </p>
          <p className="mt-1.5 text-xs muted-text leading-relaxed max-w-xl">
            Pull your live MULO Trust Receipt — every check, every link back to
            its on-chain source. Screenshot it, post it, verify it yourself.
          </p>
        </div>
        <Link
          href="/trust-receipt"
          className="btn btn-gold px-8 py-3 text-xs font-black tracking-[0.25em] shrink-0"
        >
          GET YOUR RECEIPT
        </Link>
      </section>

      <RoadmapSection />
    </div>
  );
}