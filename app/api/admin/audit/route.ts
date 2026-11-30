import { NextResponse } from "next/server";
import { verifyAdminSignature } from "@/lib/security/admin-auth";
import { readAudit, recordAudit } from "@/services/audit/audit-log";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Read-only administrator audit feed. Requires the creator wallet signature. */
export async function POST(request: Request) {
  const body = (await request.json().catch(() => null)) as {
    address?: string;
    nonce?: string;
    signature?: string;
    limit?: number;
  } | null;

  if (!body?.address || !body?.nonce || !body?.signature) {
    return NextResponse.json(
      { success: false, error: "address, nonce and signature are required." },
      { status: 400 }
    );
  }

  const auth = verifyAdminSignature({
    address: body.address,
    nonce: body.nonce,
    signature: body.signature,
  });
  if (!auth.ok) {
    await recordAudit({
      action: "admin.audit.read",
      actor: body.address,
      status: "denied",
      detail: auth.reason,
      request,
    });
    return NextResponse.json({ success: false, error: auth.reason }, { status: 403 });
  }

  const requested = Number(body.limit);
  const limit = Number.isFinite(requested)
    ? Math.max(1, Math.min(200, Math.floor(requested)))
    : 100;
  const entries = await readAudit(limit);

  await recordAudit({
    action: "admin.audit.read",
    actor: body.address,
    status: "success",
    detail: `${entries.length} entries`,
    request,
  });

  return NextResponse.json({ success: true, error: null, data: entries });
}
