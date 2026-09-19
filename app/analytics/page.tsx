import type { Metadata } from "next";
import { AnalyticsPageClient } from "@/components/analytics/AnalyticsPageClient";
import { VerifiedStatusStrip } from "@/components/site/VerifiedStatusStrip";

export const metadata: Metadata = {
  title: "Analytics",
  description: "On-chain analytics for MuloCoin.",
};

export const dynamic = "force-dynamic";

export default function AnalyticsPage() {
  return (
    <div className="space-y-4">
      <VerifiedStatusStrip />
      <AnalyticsPageClient />
    </div>
  );
}