import type { Metadata } from "next";
import { AnalyticsPageClient } from "@/components/analytics/AnalyticsPageClient";
import { ClientVerifiedStatusStrip } from "@/components/site/ClientVerifiedStatusStrip";

export const metadata: Metadata = {
  title: "Analytics",
  description: "On-chain analytics for MuloCoin.",
};

export default function AnalyticsPage() {
  return (
    <div className="space-y-4">
      <ClientVerifiedStatusStrip />
      <AnalyticsPageClient />
    </div>
  );
}