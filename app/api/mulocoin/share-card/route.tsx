import { ImageResponse } from "next/og";
import { DailyShareOGCard } from "@/components/og/DailyShareOGCard";
import { fetchOgDaily } from "@/lib/og-data";

export const dynamic = "force-dynamic";

export async function GET() {
  const data = await fetchOgDaily();
  return new ImageResponse(<DailyShareOGCard {...data} />, {
    width: 1200,
    height: 630,
  });
}
