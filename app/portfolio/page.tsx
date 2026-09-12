import type { Metadata } from "next";
import { PortfolioPageClient } from "@/components/portfolio/PortfolioPageClient";

export const metadata: Metadata = {
  title: "Portfolio",
  description: "MuloCoin portfolio tracker.",
};

export default function PortfolioPage() {
  return <PortfolioPageClient />;
}
