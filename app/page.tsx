import type { Metadata } from "next";
import { Hero } from "@/components/dashboard/Hero";
import { VerifyStrip } from "@/components/dashboard/VerifyStrip";
import { WhyMuloSection } from "@/components/dashboard/WhyMuloSection";
import { PumpfunStats } from "@/components/dashboard/PumpfunStats";
import { TokenCard } from "@/components/dashboard/TokenCard";
import { BondingCurveCard } from "@/components/dashboard/BondingCurveCard";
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

export const metadata: Metadata = {
  title: "Gold in the Digital Age",
  description:
    "MuloCoin ($MULO) is a community-owned digital asset launched fair on Solana's bonding curve. Track live price, curve progress, holders, trades and smart-money signals on the MuloCoin dashboard.",
};

export default function HomePage() {
  return (
    <div className="space-y-3">
      <Hero />
      <VerifyStrip />
      <WhyMuloSection />

      <PumpfunStats />

      <MuvaLaunchCard />

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
        <BondingCurveCard />
        <AntiRugCard />
      </div>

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

      <RoadmapSection />
    </div>
  );
}