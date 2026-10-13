import { NextResponse } from "next/server";
import { CREATOR_WALLET } from "@/lib/constants";
import { verifyAdminSignature } from "@/lib/security/admin-auth";
import {
  getJson,
  listRedemptionIds,
  rewardKeys,
  rewardsConfigured,
  type RedemptionRecord,
} from "@/lib/rewards/store";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const body = (await request.json().catch(() => null)) as {
    address?: string;
    nonce?: string;
    signature?: string;
  } | null;
  if (!body?.address || !body?.nonce || !body?.signature) {
    return NextResponse.json({ success: false, error: "Missing credentials." }, { status: 400 });
  }
  const auth = verifyAdminSignature(
    body as { address: string; nonce: string; signature: string }
  );
  if (!auth.ok) {
    return NextResponse.json({ success: false, error: auth.reason }, { status: 403 });
  }
  if (body.address !== CREATOR_WALLET) {
    return NextResponse.json({ success: false, error: "Only the creator wallet may review redemptions." }, { status: 403 });
  }
  if (!rewardsConfigured()) {
    return NextResponse.json(
      { success: false, status: "not-configured", error: "Rewards ledger is not configured." },
      { status: 503 }
    );
  }

  try {
    const ids = await listRedemptionIds(50);
    const records = (
      await Promise.all(ids.map((id) => getJson<RedemptionRecord>(rewardKeys.redeem(id)).catch(() => null)))
    ).filter((r): r is RedemptionRecord => r !== null);
    const counts = {
      pending: records.filter((r) => r.status === "pending").length,
      paid: records.filter((r) => r.status === "paid").length,
      cancelled: records.filter((r) => r.status === "cancelled").length,
    };
    return NextResponse.json({ success: true, data: { redemptions: records, counts } });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return NextResponse.json(
      { success: false, error: `Pending list failed: ${message}` },
      { status: 500 }
    );
  }
}
