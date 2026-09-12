import { NextResponse } from "next/server";
import { verifyAdminSignature } from "@/lib/security/admin-auth";
import { getTradingProvider } from "@/lib/trading/provider";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const body = (await request.json().catch(() => null)) as {
    address?: string;
    nonce?: string;
    signature?: string;
    target?: string;
  } | null;
  if (!body?.address || !body?.nonce || !body?.signature) {
    return NextResponse.json({ success: false, error: "Missing credentials." }, { status: 400 });
  }
  const auth = verifyAdminSignature(body as { address: string; nonce: string; signature: string });
  if (!auth.ok) {
    return NextResponse.json({ success: false, error: auth.reason }, { status: 403 });
  }

  const health = await getTradingProvider().getHealth();
  const networkVerified =
    health.network !== null && health.network.toLowerCase() === "mainnet";

  return NextResponse.json({
    success: true,
    data: {
      status: "not-enabled",
      actionable: false,
      reason: networkVerified
        ? "Creator withdrawals require a verified live mainnet deployment before the transfer flow can execute."
        : "Creator withdrawals are disabled: the trading provider is not reporting a verified mainnet environment.",
      network: health.network,
    },
  });
}