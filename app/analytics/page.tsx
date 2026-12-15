import type { Metadata } from "next";
import { buildPageMetadata } from "@/lib/seo";
import { AnalyticsPageClient } from "@/components/analytics/AnalyticsPageClient";
import { VerifiedStatusStrip } from "@/components/site/VerifiedStatusStrip";
import {
  fetchVerifiedSnapshot,
  initialSupplyFromSnapshot,
} from "@/services/site/verified";
import { fetchTopHolders } from "@/services/mulocoin/holders";
import { fetchRecentTrades } from "@/services/trades/feed";

export const metadata: Metadata = buildPageMetadata({
  title: "Analytics",
  description: "On-chain analytics for MuloCoin.",
  path: "/analytics",

});

// Server-rendered trust snapshot per request (like /trust-receipt): the
// RugCheck fetch is no-store, so static/ISR generation poisons it to null.
export const dynamic = "force-dynamic";

export default async function AnalyticsPage() {
  const [snapshot, holdersSeed, tradesSeed] = await Promise.all([
    fetchVerifiedSnapshot(),
    fetchTopHolders().catch(() => null),
    fetchRecentTrades().catch(() => null),
  ]);
  const initialSupply = initialSupplyFromSnapshot(snapshot);
  return (
    <div className="space-y-4">
      <VerifiedStatusStrip />
      <AnalyticsPageClient
        initialSupply={initialSupply}
        initialAnalytics={{
          priceUsd: snapshot?.priceUsd ?? null,
          curvePct: snapshot?.curvePct ?? null,
          curveSol: snapshot?.curveSol ?? null,
        }}
        initialHolders={holdersSeed}
        initialTrades={tradesSeed}
      />
    </div>
  );
}