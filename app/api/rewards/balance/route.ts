import { NextResponse } from "next/server";
import { PublicKey } from "@solana/web3.js";
import { QUESTS, utcDay } from "@/lib/rewards/quests";
import {
  getNumber,
  getString,
  rewardKeys,
  rewardsConfigured,
} from "@/lib/rewards/store";
import { DAILY_POOL_CAP, WALLET_DAILY_CAP } from "@/lib/rewards/quests";

export const runtime = "nodejs";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const address = searchParams.get("address") ?? "";
  if (!address) {
    return NextResponse.json({ success: false, error: "address is required." }, { status: 400 });
  }
  try {
    new PublicKey(address);
  } catch {
    return NextResponse.json({ success: false, error: "Invalid wallet address." }, { status: 400 });
  }

  if (!rewardsConfigured()) {
    return NextResponse.json({ success: true, data: { configured: false } });
  }

  try {
    const day = utcDay();
    const [balance, earnedToday, poolUsed] = await Promise.all([
      getNumber(rewardKeys.balance(address)),
      getNumber(rewardKeys.earnedToday(address, day)),
      getNumber(rewardKeys.pool(day)),
    ]);
    const quests = await Promise.all(
      QUESTS.map(async (quest) => {
        const scope = quest.frequency === "daily" ? day : "once";
        const claimed = (await getString(rewardKeys.claim(address, quest.id, scope))) !== null;
        return {
          id: quest.id,
          title: quest.title,
          description: quest.description,
          points: quest.points,
          frequency: quest.frequency,
          verify: quest.verify,
          claimed,
        };
      })
    );
    const referrer = await getString(rewardKeys.referrerOf(address));
    return NextResponse.json({
      success: true,
      data: {
        configured: true,
        day,
        balance,
        earnedToday,
        walletCap: WALLET_DAILY_CAP,
        poolUsed,
        poolCap: DAILY_POOL_CAP,
        quests,
        referrer,
      },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return NextResponse.json(
      { success: false, error: `Balance lookup failed: ${message}` },
      { status: 500 }
    );
  }
}