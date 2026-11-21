import type { Metadata } from "next";
import { buildPageMetadata } from "@/lib/seo";
import { JsonLd } from "@/components/seo/JsonLd";
import { ProofPage } from "@/components/proof/ProofPage";

const PATH = "/proof";
const WALLET = "CjuMwbNp1fR2MKLiSFA1PqJJfYN6My3BkDHaj8zQLQKn";

export const metadata: Metadata = buildPageMetadata({
  title: "Proof — Real On-Chain Staking Growth | MuloCoin",
  description:
    "A live, read-only staking proof page: real Solana deposits, real exchange rates and real explorer links. No custody, no projections, no APY — only on-chain data.",
  path: PATH,
  keywords: [
    "real staking proof",
    "on-chain staking growth",
    "non-custodial staking",
    "Solana staking explorer links",
  ],
});

export const dynamic = "force-dynamic";

export default function ProofRoute() {
  return (
    <>
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "WebPage",
          name: "Proof — Real On-Chain Staking Growth | MuloCoin",
          url: `https://www.mulocoin.online${PATH}`,
          isPartOf: {
            "@type": "WebSite",
            name: "MuloCoin",
            url: "https://www.mulocoin.online/",
          },
        }}
        id="proof-webpage-jsonld"
      />
      <ProofPage wallet={WALLET} />
    </>
  );
}
