import type { Metadata } from "next";
import { buildPageMetadata } from "@/lib/seo";
import { JsonLd } from "@/components/seo/JsonLd";
import { StakingPageClient } from "@/components/staking/StakingPageClient";

export const metadata: Metadata = buildPageMetadata({
  title: "Solana Staking | Delegate SOL to Top Validators – MuloCoin",
  description:
    "Stake SOL to top Solana validators directly from your wallet. Protocol minimum 1 SOL (SIMD-0490); non-custodial, on-chain delegation. SOLMINER AI picks the validator.",
  path: "/staking",
  keywords: [
    "Solana staking",
    "delegate SOL",
    "stake SOL",
    "MuloCoin staking",
    "validator",
  ],
});

export default function StakingPage() {
  return (
    <>
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "WebPage",
          name: "Solana Staking | Delegate SOL to Top Validators – MuloCoin",
          url: "https://www.mulocoin.online/staking",
          isPartOf: { "@type": "WebSite", name: "MuloCoin", url: "https://www.mulocoin.online/" },
        }}
        id="staking-webpage-jsonld"
      />
      {/* The ?ref= code is read on the client, so the shell stays static. */}
      <StakingPageClient />
    </>
  );
}