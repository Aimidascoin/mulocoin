import type { Metadata } from "next";
import Link from "next/link";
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

// Client-only widgets: the shell has no request-time data, so prerender it
// once and let the CDN serve every visitor instead of running React on each
// request.
export const dynamic = "force-static";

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
      {/* Static trust facts (immutable on-chain properties only) so the
          prerendered HTML crawlers/AI search read always states them. */}
      <section className="glass-card px-4 py-3 text-xs leading-relaxed muted-text">
        <p>
          <span className="font-bold text-foreground/90">
            Official $MULO contract:
          </span>{" "}
          <span className="font-mono break-all">
            CrW8SUAiL7hvCTkKL4esWyTE5XiqANZZo5sW3GXQpump
          </span>{" "}
          · Solana Token-2022 · Fixed supply 1,000,000,000 · Fair launch on
          pump.fun — no presale, no team allocation. Mint authority is
          renounced and freeze authority is unset on-chain, so nobody can
          print more $MULO or lock your wallet. This site is non-custodial:
          your wallet signs every swap. Honest risks: liquidity is thin at
          this early stage and memecoin prices are volatile — verify the
          mint, authorities and holders on{" "}
          <a
            href="https://solscan.io/token/CrW8SUAiL7hvCTkKL4esWyTE5XiqANZZo5sW3GXQpump"
            target="_blank"
            rel="noopener noreferrer"
            className="font-semibold text-gold-strong hover:underline"
          >
            Solscan
          </a>{" "}
          and{" "}
          <a
            href="https://rugcheck.xyz/tokens/CrW8SUAiL7hvCTkKL4esWyTE5XiqANZZo5sW3GXQpump"
            target="_blank"
            rel="noopener noreferrer"
            className="font-semibold text-gold-strong hover:underline"
          >
            RugCheck
          </a>{" "}
          before buying. See the{" "}
          <Link href="/verify" className="font-semibold text-gold-strong hover:underline">
            verification page
          </Link>{" "}
          and{" "}
          <Link
            href="/risk-disclosure"
            className="font-semibold text-gold-strong hover:underline"
          >
            risk disclosure
          </Link>
          . Not financial advice.
        </p>
      </section>
      <TradePageClient />
      <PumpfunStats />
    </div>
  );
}