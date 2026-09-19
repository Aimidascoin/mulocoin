import type { Metadata } from "next";
import Link from "next/link";
import { Hero } from "@/components/dashboard/Hero";
import { VerifiedStatusStrip } from "@/components/site/VerifiedStatusStrip";
import { WalletBalanceCard } from "@/components/dashboard/WalletBalanceCard";
import { VerifyStrip } from "@/components/dashboard/VerifyStrip";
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
import { PromoVideoSection } from "@/components/dashboard/PromoVideoSection";

export const metadata: Metadata = {
  title: "Gold in the Digital Age",
  description:
    "MuloCoin ($MULO) is a community-owned digital asset launched fair on Solana's bonding curve. Track live price, curve progress, holders, trades and smart-money signals on the MuloCoin dashboard.",
};

export const dynamic = "force-dynamic";

export default function HomePage() {
  return (
    <div className="space-y-3">
      <Hero />
      <VerifiedStatusStrip />
      <WalletBalanceCard />
      <VerifyStrip />
      <WhyMuloSection />

      <PromoVideoSection />

      <PumpfunStats />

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
          <RecentTradesWidget />
        </div>
        <div className="lg:col-span-1">
          <WhaleAlertsWidget />
        </div>
      </div>

      <HoldersWidget />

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