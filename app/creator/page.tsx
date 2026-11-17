import type { Metadata } from "next";
import { buildPageMetadata } from "@/lib/seo";
import { CreatorPageClient } from "@/components/creator/CreatorPageClient";

export const metadata: Metadata = buildPageMetadata({
  title: "Creator",
  description: "MuloCoin creator earnings and vault.",
  path: "/creator",
  noindex: true,
});

export default function CreatorPage() {
  return <CreatorPageClient />;
}
