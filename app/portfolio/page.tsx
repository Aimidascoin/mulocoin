import type { Metadata } from "next";
import { buildPageMetadata } from "@/lib/seo";
import { PortfolioPageClient } from "@/components/portfolio/PortfolioPageClient";

export const metadata: Metadata = buildPageMetadata({
  title: "Portfolio",
  description: "MuloCoin portfolio tracker.",
  path: "/portfolio",
  noindex: true,
});

export default function PortfolioPage() {
  return <PortfolioPageClient />;
}
