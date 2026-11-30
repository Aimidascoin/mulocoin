import { NextResponse } from "next/server";
import { verifyAdminSignature } from "@/lib/security/admin-auth";
import { MULOCOIN } from "@/lib/mulocoin";
import { recordAudit } from "@/services/audit/audit-log";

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
  const auth = verifyAdminSignature(body as { address: string; nonce: string; signature: string });
  if (!auth.ok) {
    await recordAudit({
      action: "admin.config",
      actor: body.address,
      status: "denied",
      detail: auth.reason,
      request,
    });
    return NextResponse.json({ success: false, error: auth.reason }, { status: 403 });
  }

  await recordAudit({
    action: "admin.config",
    actor: body.address,
    status: "success",
    request,
  });

  return NextResponse.json({
    success: true,
    data: {
      status: "readonly",
      config: {
        graduationTargetSol: MULOCOIN.graduationTargetSol,
        creatorFeeShare: MULOCOIN.creatorFeeShare,
        treasuryFeeShare: MULOCOIN.treasuryFeeShare,
        buybackFeeShare: MULOCOIN.buybackFeeShare,
        tradingFeePct: MULOCOIN.tradingFeePct,
        buybackThresholdSol: MULOCOIN.buybackThresholdSol,
        defaultSlippage: MULOCOIN.defaultSlippage,
      },
      note: "These parameters are applied by the trading program on-chain. Configuration changes are effective only after a verified mainnet deployment.",
    },
  });
}