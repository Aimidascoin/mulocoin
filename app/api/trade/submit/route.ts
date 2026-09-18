import { NextResponse } from "next/server";
import { PublicKey } from "@solana/web3.js";
import {
  GatewayError,
  parseSignedTx,
  submitSignedTransaction,
} from "@/lib/trading/pumpfun/gateway";
import { pollSignatureConfirmation } from "@/lib/trading/confirmation";
import { invalidateTradesCache } from "@/services/trades/feed";
import { TRADE_MESSAGES } from "@/lib/trading/messages";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const body = (await request.json().catch(() => null)) as {
    signedTxBase64?: string;
    wallet?: string;
    expectedMint?: string;
  } | null;

  if (!body || typeof body.signedTxBase64 !== "string") {
    return NextResponse.json(
      { success: false, error: TRADE_MESSAGES.SIGNED_TX_REQUIRED },
      { status: 400 }
    );
  }
  if (!body.wallet || !isValidPubkey(body.wallet)) {
    return NextResponse.json(
      { success: false, error: TRADE_MESSAGES.WALLET_REQUIRED },
      { status: 400 }
    );
  }

  try {
    const { payer } = parseSignedTx(body.signedTxBase64);

    console.log(
      `[trade/submit] wallet=${body.wallet} payer=${payer} len=${body.signedTxBase64.length}`
    );

    if (payer !== body.wallet) {
      return NextResponse.json(
        {
          success: false,
          error: "The signed transaction was built for a different wallet.",
        },
        { status: 400 }
      );
    }

    const result = await submitSignedTransaction(body.signedTxBase64);

    const confirmation = await pollSignatureConfirmation(result.signature, {
      maxPolls: 8,
      pollMs: 400,
      rpcTimeoutMs: 2_500,
      overallBudgetMs: 6_000,
    });

    if (confirmation.confirmed) {
      invalidateTradesCache();
    }

    console.log(
      `[trade/submit] sig=${result.signature} routed=${result.routedVia} confirmed=${confirmation.confirmed} slot=${confirmation.slot} err=${confirmation.err ?? "null"}`
    );

    return NextResponse.json({
      success: true,
      data: {
        status: "submitted",
        signature: result.signature,
        broadcast: result.routedVia,
        network: "mainnet-beta",
        confirmed: confirmation.confirmed,
        slot: confirmation.slot,
        err: confirmation.err,
      },
    });
  } catch (err) {
    const message =
      err instanceof GatewayError
        ? err.message
        : "The transaction could not be broadcast by the trading node.";
    console.log(`[trade/submit] ERROR ${message} :: ${(err as Error)?.message ?? err}`);
    return NextResponse.json({ success: false, error: message }, { status: 400 });
  }
}

function isValidPubkey(value: string): boolean {
  try {
    new PublicKey(value);
    return true;
  } catch {
    return false;
  }
}