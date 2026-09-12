import type { Metadata } from "next";
import Image from "next/image";
import { Hero } from "@/components/dashboard/Hero";
import { PumpfunStats } from "@/components/dashboard/PumpfunStats";
import { TokenCard } from "@/components/dashboard/TokenCard";
import { BondingCurveCard } from "@/components/dashboard/BondingCurveCard";
import { AntiRugCard } from "@/components/dashboard/AntiRugCard";
import { CreatorEarningsCard } from "@/components/dashboard/CreatorEarningsCard";
import { BuybackVaultCard } from "@/components/dashboard/BuybackVaultCard";
import { RecentTradesWidget } from "@/components/dashboard/RecentTradesWidget";
import { WhaleAlertsWidget } from "@/components/dashboard/WhaleAlertsWidget";
import { PriceAlertCard } from "@/components/dashboard/PriceAlertCard";
import { CommunityWidget } from "@/components/dashboard/CommunityWidget";
import { HoldersWidget } from "@/components/dashboard/HoldersWidget";
import { MuvaLaunchCard } from "@/components/muva/MuvaLaunchCard";

export const metadata: Metadata = {
  title: "Trade MULO on Solana",
  description:
    "MuloCoin ($MULO) is a Solana community token launched via bonding curve. Track live price, bonding curve progress, holders, trades, and community on the MuloCoin dashboard.",
};

export default function HomePage() {
  return (
    <div className="space-y-3">
      <div className="relative -mx-4 md:-mx-8">
        <Image
          src="/branding/image7-two.jpg"
          alt="MuloCoin — Gold in the Digital Age"
          width={1500}
          height={500}
          priority
          sizes="100vw"
          className="h-auto w-full rounded-xl border border-white/10 object-contain"
        />
        <div className="pointer-events-none absolute right-3 bottom-3 md:right-6 md:bottom-6">
          <Image
            src="/branding/image8.jpg"
            alt="MuloCoin $MULO seal"
            width={1024}
            height={1024}
            className="h-16 w-16 md:h-24 md:w-24 rounded-2xl border-2 border-gold/60 object-cover shadow-lg shadow-black/50"
          />
        </div>
      </div>

      <Hero />
      <PumpfunStats />

      <MuvaLaunchCard />

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
        <BondingCurveCard />
        <AntiRugCard />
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
    </div>
  );
}