import { ImageResponse } from "next/og";
import { TrustReceiptOGCard } from "@/components/og/TrustReceiptOGCard";
import { fetchOgReceiptData } from "@/lib/og-data";

export const alt = "MuloCoin Trust Receipt — RugCheck 100/100, mint renounced, verified on-chain.";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";
export const dynamic = "force-dynamic";

export default async function Image() {
  const data = await fetchOgReceiptData();
  return new ImageResponse(<TrustReceiptOGCard {...data} />, { ...size });
}