import type { Metadata } from "next";
import { buildPageMetadata } from "@/lib/seo";
import { AnalyticsPageClient } from "@/components/analytics/AnalyticsPageClient";
import { VerifiedStatusStrip } from "@/components/site/VerifiedStatusStrip";

export const metadata: Metadata = buildPageMetadata({
  title: "Analytics",
  description: "On-chain analytics for MuloCoin.",
  path: "/analytics",

});

// Server-rendered trust snapshot per request (like /trust-receipt): the
// RugCheck fetch is no-store, so static/ISR generation poisons it to null.
export const dynamic = "force-dynamic";

export default function AnalyticsPage() {
  return (
    <div className="space-y-4">
      <VerifiedStatusStrip />
      <AnalyticsPageClient />
    </div>
  );
}