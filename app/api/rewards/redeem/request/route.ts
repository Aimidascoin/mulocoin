import { NextResponse } from "next/server";
import { randomBytes } from "node:crypto";
import { PublicKey } from "@solana/web3.js";
import { MULOCOIN } from "@/lib/mulocoin";
import { CREATOR_WALLET } from "@/lib/constants";
import {
  NONCE_EX_SECONDS,
  nonceSpentHash,
  verifyRewardsSignature,
} from "@/lib/rewards/auth";
import { muloBaseUnitsForPoints, muloPerPoint, utcDay } from "@/lib/rewards/quests";
import {
  decrBy,
  del,
  expire,
  getNumber,
  getString,
  incrBy,
  newRedemptionId,
  pushRedemption,
  rewardKeys,
  rewardsConfigured,
  setNX,
  type RedemptionRecord,
} from "@/lib/rewards/store";
import { getMuloBalanceUi, isCurveGraduated } from "@/lib/rewards/verify";

export const runtime = "nodejs";

const DAY_SECONDS = 24 * 60 * 60;

export async function POST(request: Request) {
  const body = (await request.json().catch(() => null)) as {
    address?: string;
    nonce?: string;
    signature?: string;
  } | null;
  if (!body?.address || !body?.nonce || !body?.signature) {
    return NextResponse.json(
      { success: false, error: "address, nonce and signature are required." },
      { status: 400 }
    );
  }
  const address = body.address;

  try {
    new PublicKey(address);
  } catch {
    return NextResponse.json({ success: false, error: "Invalid wallet address." }, { status: 400 });
  }

  const auth = verifyRewardsSignature({ address, nonce: body.nonce, signature: body.signature });
  if (!auth.ok) {
    return NextResponse.json({ success: false, error: auth.reason }, { status: 403 });
  }

  if (!rewardsConfigured()) {
    return NextResponse.json(
      { success: false, status: "not-configured", error: "Rewards open soon." },
      { status: 503 }
    );
  }

  try {
    if (!(await isCurveGraduated())) {
      return NextResponse.json(
        {
          success: false,
          status: "locked",
          error: "Redemption opens when the bonding curve graduates. Points are safe until then.",
        },
        { status: 409 }
      );
    }

    // Global single-use for the challenge.
    const nonceWon = await setNX(rewardKeys.nonce(nonceSpentHash(body.nonce)), "1", NONCE_EX_SECONDS);
    if (!nonceWon) {
      return NextResponse.json(
        { success: false, error: "Challenge already used. Request a new one." },
        { status: 409 }
      );
    }

    const balance = await getNumber(rewardKeys.balance(address));
    if (balance <= 0) {
      return NextResponse.json(
        { success: false, error: "No points to redeem." },
        { status: 409 }
      );
    }

    // One open redemption per wallet (also serializes concurrent requests).
    const id = newRedemptionId(utcDay(), randomBytes(3).toString("hex"));
    const gateWon = await setNX(rewardKeys.redeemOpen(address), id, 365 * DAY_SECONDS);
    if (!gateWon) {
      const existing = await getString(rewardKeys.redeemOpen(address));
      return NextResponse.json(
        {
          success: false,
          error: "You already have a pending redemption.",
          data: { redemptionId: existing },
        },
        { status: 409 }
      );
    }

    const rate = muloPerPoint();
    const muloBase = muloBaseUnitsForPoints(balance, rate);
    if (muloBase <= BigInt(0)) {
      await del(rewardKeys.redeemOpen(address));
      return NextResponse.json({ success: false, error: "Nothing to redeem." }, { status: 409 });
    }

    const treasuryMulo = await getMuloBalanceUi(new PublicKey(CREATOR_WALLET)).catch(() => null);
    const muloUi = Number(muloBase) / 10 ** MULOCOIN.decimals;
    if (treasuryMulo === null || treasuryMulo < muloUi) {
      await del(rewardKeys.redeemOpen(address));
      return NextResponse.json(
        {
          success: false,
          status: "treasury-short",
          error: "Treasury cannot cover this redemption right now. Points stay put — try again later.",
        },
        { status: 409 }
      );
    }

    // Debit the full balance (referral awards landing mid-flight only add; they cannot overdraw here).
    const remaining = await decrBy(rewardKeys.balance(address), balance);
    if (remaining < 0) {
      await incrBy(rewardKeys.balance(address), balance);
      await del(rewardKeys.redeemOpen(address));
      return NextResponse.json({ success: false, error: "Balance changed mid-request. Try again." }, { status: 409 });
    }
    await expire(rewardKeys.balance(address), 365 * DAY_SECONDS);

    const record: RedemptionRecord = {
      id,
      wallet: address,
      points: balance,
      muloBaseUnits: muloBase.toString(),
      status: "pending",
      ts: Date.now(),
    };
    await pushRedemption(record);

    return NextResponse.json({
      success: true,
      data: { id, points: balance, mulo: muloUi, rateMuloPerPoint: rate, status: "pending" },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return NextResponse.json(
      { success: false, error: `Redemption request failed: ${message}` },
      { status: 500 }
    );
  }
}
