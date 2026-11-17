import type { Metadata } from "next";
import { TradePageClient } from "@/components/trading/TradePageClient";
import { buildPageMetadata } from "@/lib/seo";
import { JsonLd } from "@/components/seo/JsonLd";
import { PumpfunStats } from "@/components/dashboard/PumpfunStats";
import { ClientVerifiedStatusStrip } from "@/components/site/ClientVerifiedStatusStrip";

export const metadata: Metadata = buildPageMetadata({
  title: "Buy MULO | Official MuloCoin Token Information",
  description:
    "Buy MULO on the official MuloCoin trading page. Review token information, live price and trading details on Solana before you trade.",
  path: "/trade",
  keywords: [
    "Buy MULO",
    "MuloCoin token information",
    "MULO Solana",
    "trade MULO",
  ],
});

export default function TradePage() {
  return (
    <div className="space-y-4">
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "WebPage",
          name: "Buy MULO | Official MuloCoin Token Information",
          url: "https://www.mulocoin.online/trade",
          isPartOf: { "@type": "WebSite", name: "MuloCoin", url: "https://www.mulocoin.online/" },
        }}
        id="trade-webpage-jsonld"
      />
      <ClientVerifiedStatusStrip />
      <TradePageClient />
      <PumpfunStats />
    </div>
  );
}