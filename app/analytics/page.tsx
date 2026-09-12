import type { Metadata } from "next";
import { AnalyticsPageClient } from "@/components/analytics/AnalyticsPageClient";

export const metadata: Metadata = {
  title: "Analytics",
  description: "On-chain analytics for MuloCoin.",
};

export default function AnalyticsPage() {
  return <AnalyticsPageClient />;
}
