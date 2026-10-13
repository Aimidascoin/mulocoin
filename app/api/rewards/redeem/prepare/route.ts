import { NextResponse } from "next/server";
import { PublicKey } from "@solana/web3.js";
import { CREATOR_WALLET } from "@/lib/constants";
import { verifyAdminSignature } from "@/lib/security/admin-auth";
import { buildRedemptionPayout } from "@/lib/rewards/payout";
import {
  getJson,
  rewardKeys,
  rewardsConfigured,
  setJson,
  type RedemptionRecord,
} from "@/lib/rewards/store";

export const runtime = "nodejs";

const BLOCKHASH_TTL_MS = 90_000;
const YEAR_SECONDS = 365 * 24 * 60 * 60;

export async function POST(request: Request) {
  const body = (await request.json().catch(() => null)) as {
    address?: string;
    nonce?: string;
    signature?: string;
    id?: string;
  } | null;
  if (!body?.address || !body?.nonce || !body?.signature || !body?.id) {
    return NextResponse.json({ success: false, error: "Missing credentials or redemption id." }, { status: 400 });
  }
  const auth = verifyAdminSignature(
    body as { address: string; nonce: string; signature: string }
  );
  if (!auth.ok) {
    return NextResponse.json({ success: false, error: auth.reason }, { status: 403 });
  }
  if (body.address !== CREATOR_WALLET) {
    return NextResponse.json({ success: false, error: "Only the creator wallet may pay redemptions." }, { status: 403 });
  }
  if (!rewardsConfigured()) {
    return NextResponse.json(
      { success: false, status: "not-configured", error: "Rewards ledger is not configured." },
      { status: 503 }
    );
  }

  try {
    const record = await getJson<RedemptionRecord>(rewardKeys.redeem(body.id));
    if (!record) {
      return NextResponse.json({ success: false, error: "Redemption not found." }, { status: 404 });
    }
    if (record.status !== "pending") {
      return NextResponse.json(
        { success: false, error: `Redemption is already ${record.status}.` },
        { status: 409 }
      );
    }

    let user: PublicKey;
    try {
      user = new PublicKey(record.wallet);
    } catch {
      return NextResponse.json({ success: false, error: "Redemption wallet is invalid." }, { status: 422 });
    }

    const payout = await buildRedemptionPayout({
      treasury: new PublicKey(CREATOR_WALLET),
      user,
      muloBaseUnits: BigInt(record.muloBaseUnits),
    }).catch((err: unknown) => {
      const message = err instanceof Error ? err.message : String(err);
      throw new Error(`Payout build failed: ${message}`);
    });

    record.messageHash = payout.messageHash;
    record.sourceAta = payout.sourceAta;
    record.destAta = payout.destAta;
    await setJson(rewardKeys.redeem(record.id), record, YEAR_SECONDS);

    return NextResponse.json({
      success: true,
      data: {
        id: record.id,
        description: `Pay ${record.points} pts as MULO to ${record.wallet}`,
        txBase64: payout.transaction.serialize({ requireAllSignatures: false }).toString("base64"),
        expiresAt: Date.now() + BLOCKHASH_TTL_MS,
        sourceAta: payout.sourceAta,
        destAta: payout.destAta,
        destCreated: payout.destCreated,
        points: record.points,
        muloBaseUnits: record.muloBaseUnits,
      },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return NextResponse.json(
      { success: false, error: message.startsWith("Payout build failed") ? message : `Prepare failed: ${message}` },
      { status: 422 }
    );
  }
}
