import { NextResponse } from "next/server";
import { recommend } from "@/services/validator-intelligence/recommendation-service";
import { getPremiumWallet } from "@/lib/premium/auth";
import { RECOMMENDATION_PROFILES, type RecommendationProfile } from "@/lib/intelligence/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function parseProfile(value: string | null): RecommendationProfile {
  if (value && (RECOMMENDATION_PROFILES as string[]).includes(value)) {
    return value as RecommendationProfile;
  }
  return "BALANCED";
}

export async function GET(request: Request) {
  const url = new URL(request.url);
  const profile = parseProfile(url.searchParams.get("profile"));
  const force = url.searchParams.get("force") === "1";
  try {
    const premium = getPremiumWallet(request) !== null;
    const data = await recommend(profile, { force, premium });
    return NextResponse.json({ success: true, data });
  } catch (err) {
    console.error("[ai/recommendation] failed:", err);
    return NextResponse.json(
      {
        success: false,
        error:
          err instanceof Error
            ? err.message
            : "Could not generate a validator recommendation.",
        data: null,
      },
      { status: 503 }
    );
  }
}
