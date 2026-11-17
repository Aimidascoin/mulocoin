import type { Metadata } from "next";
import { buildPageMetadata } from "@/lib/seo";
import { AnalyticsPageClient } from "@/components/analytics/AnalyticsPageClient";
import { ClientVerifiedStatusStrip } from "@/components/site/ClientVerifiedStatusStrip";

export const metadata: Metadata = buildPageMetadata({
  title: "Analytics",
  description: "On-chain analytics for MuloCoin.",
  path: "/analytics",

});

export default function AnalyticsPage() {
  return (
    <div className="space-y-4">
      <ClientVerifiedStatusStrip />
      <AnalyticsPageClient />
    </div>
  );
}