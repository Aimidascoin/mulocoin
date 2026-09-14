import { ImageResponse } from "next/og";
import { RugCheckOGCard } from "@/components/og/RugCheckOGCard";
import { fetchOgReceiptData } from "@/lib/og-data";

export const alt =
  "MuloCoin Rug Check — the 5 checks every buyer should run, with live on-chain scores. RugCheck 100/100.";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";
export const dynamic = "force-dynamic";

export default async function Image() {
  const data = await fetchOgReceiptData();
  return new ImageResponse(<RugCheckOGCard {...data} />, { ...size });
}