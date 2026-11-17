import type { Metadata } from "next";
import { CommunityPageClient } from "@/components/community/CommunityPageClient";
import { buildPageMetadata } from "@/lib/seo";
import { JsonLd } from "@/components/seo/JsonLd";

export const metadata: Metadata = buildPageMetadata({
  title: "MuloCoin Community | Official MULO Updates",
  description:
    "MuloCoin ($MULO) community hub: official updates, links and community resources for the Solana token.",
  path: "/community",
  keywords: [
    "MuloCoin community",
    "MULO updates",
    "MuloCoin Solana",
  ],
});

export default function CommunityPage() {
  return (
    <>
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "WebPage",
          name: "MuloCoin Community | Official MULO Updates",
          url: "https://www.mulocoin.online/community",
          isPartOf: { "@type": "WebSite", name: "MuloCoin", url: "https://www.mulocoin.online/" },
        }}
        id="community-webpage-jsonld"
      />
      <CommunityPageClient />
    </>
  );
}