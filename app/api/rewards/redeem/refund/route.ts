import { NextResponse } from "next/server";
import { CREATOR_WALLET } from "@/lib/constants";
import { verifyAdminSignature } from "@/lib/security/admin-auth";
import { recordAudit } from "@/services/audit/audit-log";
import {
  del,
  getJson,
  incrBy,
  rewardKeys,
  rewardsConfigured,
  setJson,
  type RedemptionRecord,
} from "@/lib/rewards/store";

export const runtime = "nodejs";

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
    await recordAudit({
      action: "rewards.redeem.refund",
      actor: body.address,
      status: "denied",
      detail: auth.reason,
      request,
    });
    return NextResponse.json({ success: false, error: auth.reason }, { status: 403 });
  }
  if (body.address !== CREATOR_WALLET) {
    return NextResponse.json({ success: false, error: "Only the creator wallet may refund redemptions." }, { status: 403 });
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
    record.status = "cancelled";
    await setJson(rewardKeys.redeem(record.id), record, YEAR_SECONDS);
    await incrBy(rewardKeys.balance(record.wallet), record.points);
    await del(rewardKeys.redeemOpen(record.wallet));
    await recordAudit({
      action: "rewards.redeem.refund",
      actor: body.address,
      status: "success",
      detail: record.id,
      request,
    });
    return NextResponse.json({
      success: true,
      data: { id: record.id, status: "cancelled", pointsRefunded: record.points },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return NextResponse.json(
      { success: false, error: `Refund failed: ${message}` },
      { status: 500 }
    );
  }
}
