import { NextResponse } from "next/server";
import { PublicKey } from "@solana/web3.js";
import { generateRewardsNonce } from "@/lib/rewards/auth";
import { rewardsConfigured } from "@/lib/rewards/store";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const body = (await request.json().catch(() => null)) as { address?: string } | null;
  if (!body?.address) {
    return NextResponse.json({ success: false, error: "address is required." }, { status: 400 });
  }
  try {
    new PublicKey(body.address);
  } catch {
    return NextResponse.json({ success: false, error: "Invalid wallet address." }, { status: 400 });
  }
  if (!rewardsConfigured()) {
    return NextResponse.json(
      { success: false, status: "not-configured", error: "Rewards open soon." },
      { status: 503 }
    );
  }
  const { nonce, expiresAt, message } = generateRewardsNonce(body.address);
  return NextResponse.json({ success: true, data: { nonce, message, expiresAt } });
}