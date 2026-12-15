import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import { ToastProvider } from "@/components/ui/toast";
import { WalletProviders } from "@/components/providers/WalletProviders";
import { DashboardShell } from "@/components/dashboard/DashboardShell";
import { SOCIAL_LINKS } from "@/lib/constants";
import { MULOCOIN } from "@/lib/mulocoin";
import { SITE_URL, isValidUrl } from "@/lib/seo";
import { JsonLd } from "@/components/seo/JsonLd";
import { FunnelBeacon } from "@/components/ops/FunnelBeacon";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

const HOME_DESCRIPTION =
  "MuloCoin ($MULO) is a community-driven digital token built on Solana. Explore live blockchain data, tokenomics, trading information, community updates and the official MULO token verification page.";

const ORGANIZATION_JSON_LD = {
  "@context": "https://schema.org",
  "@type": "Organization",
  name: "MuloCoin",
  url: `${SITE_URL}/`,
  logo: `${SITE_URL}/branding/mulocoin-og.png`,
  description: HOME_DESCRIPTION,
  sameAs: [
    SOCIAL_LINKS.twitter,
    SOCIAL_LINKS.telegram,
    SOCIAL_LINKS.discord,
    // Canonical third-party token profiles — helps search/AI entity
    // resolution tie the official site to the one true $MULO mint.
    `https://pump.fun/coin/${MULOCOIN.mint}`,
    `https://solscan.io/token/${MULOCOIN.mint}`,
    `https://dexscreener.com/solana/${MULOCOIN.mint}`,
    `https://rugcheck.xyz/tokens/${MULOCOIN.mint}`,
    `https://www.geckoterminal.com/solana/tokens/${MULOCOIN.mint}`,
  ].filter(isValidUrl),
};

const WEBSITE_JSON_LD = {
  "@context": "https://schema.org",
  "@type": "WebSite",
  name: "MuloCoin",
  url: `${SITE_URL}/`,
  description: HOME_DESCRIPTION,
};

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  verification: {
    google:
      process.env.GOOGLE_SITE_VERIFICATION?.trim() ||
      "U7jTPoFzAyBEK2ujS7HAs9XUnPg2FltbjPBKwIeV6pE",
  },
  title: {
    default: "MuloCoin (MULO) | Solana Digital Token – Official Website",
    template: "%s",
  },
  description: HOME_DESCRIPTION,
  keywords: [
    "MuloCoin",
    "MULO token",
    "MuloCoin Solana",
    "MULO official website",
    "MuloCoin tokenomics",
    "MULO dashboard",
    "MULO contract address",
    "Solana digital token",
  ],
  alternates: {
    canonical: `${SITE_URL}/`,
  },
  openGraph: {
    title: "MuloCoin (MULO) | Solana Digital Token – Official Website",
    description: HOME_DESCRIPTION,
    type: "website",
    siteName: "MuloCoin",
    url: `${SITE_URL}/`,
    locale: "en_US",
    images: [
      {
        url: "/og-image.png",
        width: 1200,
        height: 630,
        alt: "MuloCoin (MULO) – Official website",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "MuloCoin (MULO) | Solana Digital Token – Official Website",
    description: HOME_DESCRIPTION,
    images: ["/og-image.png"],
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">
        <JsonLd data={ORGANIZATION_JSON_LD} id="organization-jsonld" />
        <JsonLd data={WEBSITE_JSON_LD} id="website-jsonld" />
        <ToastProvider>
          <WalletProviders>
            <DashboardShell>{children}</DashboardShell>
            <FunnelBeacon />
          </WalletProviders>
        </ToastProvider>
      </body>
    </html>
  );
}
