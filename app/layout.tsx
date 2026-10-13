import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import { ToastProvider } from "@/components/ui/toast";
import { WalletProviders } from "@/components/providers/WalletProviders";
import { DashboardShell } from "@/components/dashboard/DashboardShell";
import { SOCIAL_LINKS } from "@/lib/constants";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

const SITE_URL =
  process.env.NEXT_PUBLIC_SITE_URL || "https://www.mulocoin.online";

const ORGANIZATION_JSON_LD = {
  "@context": "https://schema.org",
  "@type": "Organization",
  name: "MuloCoin",
  url: SITE_URL,
  logo: `${SITE_URL}/branding/mulocoin-og.png`,
  description:
    "MuloCoin ($MULO) is a community-owned digital asset launched fair on Solana's bonding curve.",
  sameAs: [
    SOCIAL_LINKS.twitter,
    SOCIAL_LINKS.telegram,
    SOCIAL_LINKS.discord,
    SOCIAL_LINKS.whatsapp,
  ].filter(Boolean),
};

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  verification: {
    google: "U7jTPoFzAyBEK2ujS7HAs9XUnPg2FltbjPBKwIeV6pE",
  },
  title: {
    default: "MuloCoin — Gold in the Digital Age",
    template: "%s | MuloCoin",
  },
  description:
    "MuloCoin ($MULO) is a community-owned digital asset launched fair on Solana's bonding curve. Track live price, curve progress, holders, trades and smart-money signals on the MuloCoin dashboard.",
  keywords: [
    "MuloCoin",
    "MULO",
    "Solana",
    "crypto dashboard",
    "trading",
    "bonding curve",
    "DeFi",
    "GMGN",
    "smart money",
    "community token",
    "digital gold",
  ],
  alternates: {
    canonical: SITE_URL,
  },
  openGraph: {
    title: "MuloCoin — Gold in the Digital Age",
    description:
      "MuloCoin ($MULO) is a community-owned digital asset launched fair on Solana's bonding curve. Track live price, curve progress, holders, trades and smart-money signals on the MuloCoin dashboard.",
    type: "website",
    siteName: "MuloCoin",
    url: SITE_URL,
    images: [
      {
        url: `${SITE_URL}/branding/mulocoin-og.png`,
        width: 1200,
        height: 630,
        alt: "MuloCoin — Official brand card",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "MuloCoin — Gold in the Digital Age",
    description:
      "MuloCoin ($MULO) is a community-owned digital asset launched fair on Solana's bonding curve. Track live price, curve progress, holders, trades and smart-money signals on the MuloCoin dashboard.",
    images: [`${SITE_URL}/branding/mulocoin-og.png`],
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(ORGANIZATION_JSON_LD) }}
        />
        <ToastProvider>
          <WalletProviders>
            <DashboardShell>{children}</DashboardShell>
          </WalletProviders>
        </ToastProvider>
      </body>
    </html>
  );
}