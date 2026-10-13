import { NextResponse } from "next/server";
import { PublicKey } from "@solana/web3.js";
import { MULOCOIN } from "@/lib/mulocoin";
import { muloBaseUnitsForPoints, muloPerPoint } from "@/lib/rewards/quests";
import {
  getJson,
  getNumber,
  getString,
  rewardKeys,
  rewardsConfigured,
  type RedemptionRecord,
} from "@/lib/rewards/store";
import { curveProgress, getMuloBalanceUi, isCurveGraduated } from "@/lib/rewards/verify";
import { CREATOR_WALLET } from "@/lib/constants";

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
    const [graduated, curve, balance, openId, treasuryMulo] = await Promise.all([
      isCurveGraduated(),
      curveProgress(),
      getNumber(rewardKeys.balance(address)),
      getString(rewardKeys.redeemOpen(address)).catch(() => null),
      getMuloBalanceUi(new PublicKey(CREATOR_WALLET)).catch(() => null),
    ]);
    const rate = muloPerPoint();
    const open = openId ? await getJson<RedemptionRecord>(rewardKeys.redeem(openId)).catch(() => null) : null;
    return NextResponse.json({
      success: true,
      data: {
        configured: true,
        graduated,
        curve,
        rateMuloPerPoint: rate,
        balance,
        muloForBalance: Number(muloBaseUnitsForPoints(balance, rate)) / 10 ** MULOCOIN.decimals,
        open: open && open.status === "pending" ? open : null,
        treasuryMulo,
      },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return NextResponse.json(
      { success: false, error: `Redemption lookup failed: ${message}` },
      { status: 500 }
    );
  }
}
