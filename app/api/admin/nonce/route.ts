import { NextResponse } from "next/server";
import { PublicKey } from "@solana/web3.js";
import { generateAdminNonce } from "@/lib/security/admin-auth";
import { recordAudit } from "@/services/audit/audit-log";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const body = (await request.json().catch(() => null)) as { address?: string } | null;
  const address = body?.address;
  if (!address || !isValidPubkey(address)) {
    return NextResponse.json(
      { success: false, error: "A valid wallet address is required." },
      { status: 400 }
    );
  }
  const challenge = generateAdminNonce(address);
  await recordAudit({
    action: "admin.nonce-issued",
    actor: address,
    status: "info",
    detail: `expires ${new Date(challenge.expiresAt).toISOString()}`,
    request,
  });
  return NextResponse.json({ success: true, data: challenge });
}

function isValidPubkey(value: string): boolean {
  try {
    new PublicKey(value);
    return true;
  } catch {
    return false;
  }
}