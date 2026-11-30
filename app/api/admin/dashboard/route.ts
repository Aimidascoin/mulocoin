import { NextResponse } from "next/server";
import { verifyAdminSignature } from "@/lib/security/admin-auth";
import { buildProviderVerification, tradingEnabled } from "@/lib/trading/provider";
import { MULOCOIN } from "@/lib/mulocoin";
import { CREATOR_WALLET, MULO_MINT, TARGET_NETWORK } from "@/lib/constants";
import { recordAudit } from "@/services/audit/audit-log";

export const runtime = "nodejs";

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

  const auth = verifyAdminSignature({
    address: body.address,
    nonce: body.nonce,
    signature: body.signature,
  });
  if (!auth.ok) {
    await recordAudit({
      action: "admin.dashboard",
      actor: body.address,
      status: "denied",
      detail: auth.reason,
      request,
    });
    return NextResponse.json({ success: false, error: auth.reason }, { status: 403 });
  }

  await recordAudit({
    action: "admin.dashboard",
    actor: body.address,
    status: "success",
    request,
  });
  const verification = await buildProviderVerification();

  return NextResponse.json({
    success: true,
    data: {
      authorizedWallet: body.address,
      network: { display: "Solana Mainnet Beta", target: TARGET_NETWORK },
      mint: MULO_MINT,
      creatorWallet: CREATOR_WALLET,
      config: {
        graduationTargetSol: MULOCOIN.graduationTargetSol,
        creatorFeeShare: MULOCOIN.creatorFeeShare,
        treasuryFeeShare: MULOCOIN.treasuryFeeShare,
        buybackFeeShare: MULOCOIN.buybackFeeShare,
        tradingFeePct: MULOCOIN.tradingFeePct,
        buybackThresholdSol: MULOCOIN.buybackThresholdSol,
        defaultSlippage: MULOCOIN.defaultSlippage,
      },
      provider: {
        tradingEnabled: tradingEnabled(verification),
        rpcConnected: verification.rpcConnected,
        rpcNetworkVerified: verification.rpcNetworkVerified,
        providerReachable: verification.providerReachable,
        providerNetwork: verification.providerNetwork,
        networkMatch: verification.networkMatch,
        programVerified: verification.programVerified,
        marketExists: verification.marketExists,
        marketActive: verification.marketActive,
      },
    },
  });
}