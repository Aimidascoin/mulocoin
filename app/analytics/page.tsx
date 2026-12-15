import type { Metadata } from "next";
import { buildPageMetadata } from "@/lib/seo";
import { AnalyticsPageClient } from "@/components/analytics/AnalyticsPageClient";
import { VerifiedStatusStrip } from "@/components/site/VerifiedStatusStrip";

export const metadata: Metadata = buildPageMetadata({
  title: "Analytics",
  description: "On-chain analytics for MuloCoin.",
  path: "/analytics",

});

// Server-rendered trust snapshot refreshed at most every 60s (see /status).
export const revalidate = 60;

export default function AnalyticsPage() {
  return (
    <div className="space-y-4">
      <VerifiedStatusStrip />
      <AnalyticsPageClient />
    </div>
  );
}