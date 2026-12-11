import { NextResponse } from "next/server";
import { verifyAdminSignature } from "@/lib/security/admin-auth";
import { recordAudit } from "@/services/audit/audit-log";
import { buildOwnerBriefReport } from "@/services/ops/owner-brief";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Owner Daily Brief (backend intelligence, Phase 1–3).
 * Creator-wallet signature required, same pattern as /api/admin/config.
 * Read-only: the brief can recommend actions but never executes one.
 */
export async function POST(request: Request) {
  const body = (await request.json().catch(() => null)) as {
    address?: string;
    nonce?: string;
    signature?: string;
  } | null;

  if (!body?.address || !body?.nonce || !body?.signature) {
    return NextResponse.json(
      { success: false, error: "Missing credentials." },
      { status: 400 }
    );
  }

  const auth = verifyAdminSignature(body as { address: string; nonce: string; signature: string });
  if (!auth.ok) {
    await recordAudit({
      action: "admin.brief",
      actor: body.address,
      status: "denied",
      detail: auth.reason,
      request,
    });
    return NextResponse.json({ success: false, error: auth.reason }, { status: 403 });
  }

  await recordAudit({
    action: "admin.brief",
    actor: body.address,
    status: "success",
    request,
  });

  const report = await buildOwnerBriefReport();
  return NextResponse.json({ success: true, data: report });
}
