import { ImageResponse } from "next/og";
import { MuloOGCard } from "@/components/og/MuloOGCard";
import { fetchOgTrust } from "@/lib/og-data";

export const alt = "MuloCoin ($MULO) — Gold in the digital age. Verified on-chain on Solana.";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";
export const revalidate = 300;

export default async function Image() {
  const { rugScore100, riskCount } = await fetchOgTrust();
  return new ImageResponse(<MuloOGCard rugScore100={rugScore100} riskCount={riskCount} />, {
    ...size,
  });
}