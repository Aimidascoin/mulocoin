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

export default async function StakingPage({
  searchParams,
}: {
  searchParams: Promise<{ ref?: string | string[] }>;
}) {
  const params = await searchParams;
  const rawRef = Array.isArray(params.ref) ? params.ref[0] : params.ref;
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
      <StakingPageClient referrer={rawRef ?? null} />
    </>
  );
}