import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import { ToastProvider } from "@/components/ui/toast";
import { WalletProviders } from "@/components/providers/WalletProviders";
import { DashboardShell } from "@/components/dashboard/DashboardShell";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  metadataBase: new URL(
    process.env.NEXT_PUBLIC_SITE_URL || "https://mulocoin.online"
  ),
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
    canonical: process.env.NEXT_PUBLIC_SITE_URL || "https://mulocoin.online",
  },
  openGraph: {
    title: "MuloCoin — Gold in the Digital Age",
    description:
      "MuloCoin ($MULO) is a community-owned digital asset launched fair on Solana's bonding curve. Track live price, curve progress, holders, trades and smart-money signals on the MuloCoin dashboard.",
    type: "website",
    siteName: "MuloCoin",
    url: process.env.NEXT_PUBLIC_SITE_URL || "https://mulocoin.online",
    images: [
      {
        url: "/branding/mulocoin-og.png",
        width: 1200,
        height: 630,
        alt: "MuloCoin — Gold in the Digital Age",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "MuloCoin — Gold in the Digital Age",
    description:
      "MuloCoin ($MULO) is a community-owned digital asset launched fair on Solana's bonding curve. Track live price, curve progress, holders, trades and smart-money signals on the MuloCoin dashboard.",
    images: ["/branding/mulocoin-og.png"],
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">
        <ToastProvider>
          <WalletProviders>
            <DashboardShell>{children}</DashboardShell>
          </WalletProviders>
        </ToastProvider>
      </body>
    </html>
  );
}