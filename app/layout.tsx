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
    default: "MuloCoin — Trade MULO on Solana",
    template: "%s | MuloCoin",
  },
  description:
    "MuloCoin ($MULO) is a Solana community token launching via bonding curve. Trade, track analytics, portfolio and community on the live dashboard.",
  keywords: [
    "MuloCoin",
    "MULO",
    "Solana",
    "crypto dashboard",
    "trading",
    "bonding curve",
    "DeFi",
  ],
  openGraph: {
    title: "MuloCoin — Trade MULO on Solana",
    description:
      "MuloCoin ($MULO) is a Solana community token launching via bonding curve. Trade, track analytics, portfolio and community on the live dashboard.",
    type: "website",
    siteName: "MuloCoin",
    url: process.env.NEXT_PUBLIC_SITE_URL || "https://mulocoin.online",
    images: [
      {
        url: "/branding/mulocoin-og.png",
        width: 1200,
        height: 630,
        alt: "MuloCoin — $MULO on Solana",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "MuloCoin — Trade MULO on Solana",
    description:
      "MuloCoin ($MULO) is a Solana community token launching via bonding curve. Trade, track analytics, portfolio and community on the live dashboard.",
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