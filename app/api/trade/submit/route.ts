import { NextResponse } from "next/server";
import { PublicKey } from "@solana/web3.js";
import {
  GatewayError,
  parseSignedTx,
  submitSignedTransaction,
} from "@/lib/trading/pumpfun/gateway";
import { getServerConnection } from "@/services/solana/server";

export const runtime = "nodejs";

const CONFIRM_POLL_MS = 500;
const CONFIRM_MAX_POLLS = 24;

export async function POST(request: Request) {
  const body = (await request.json().catch(() => null)) as {
    signedTxBase64?: string;
    wallet?: string;
    expectedMint?: string;
  } | null;

  if (!body || typeof body.signedTxBase64 !== "string") {
    return NextResponse.json(
      { success: false, error: "A signed transaction is required." },
      { status: 400 }
    );
  }
  if (!body.wallet || !isValidPubkey(body.wallet)) {
    return NextResponse.json(
      { success: false, error: "A valid wallet address is required." },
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

    const confirmation = await waitForConfirmation(result.signature);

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

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function waitForConfirmation(signature: string): Promise<{
  confirmed: boolean;
  slot: number | null;
  err: string | null;
}> {
  const connection = getServerConnection();

  for (let attempt = 0; attempt < CONFIRM_MAX_POLLS; attempt++) {
    try {
      const status = await connection.getSignatureStatus(signature, {
        searchTransactionHistory: false,
      });
      const value = status?.value;
      if (value) {
        if (value.err) {
          const raw = compactErr(value.err);
          return {
            confirmed: true,
            slot: value.slot ?? null,
            err: friendlyErr(raw),
          };
        }
        if (
          value.confirmationStatus === "confirmed" ||
          value.confirmationStatus === "finalized"
        ) {
          return { confirmed: true, slot: value.slot ?? null, err: null };
        }
      }
    } catch {
      // transient RPC read failure — keep polling
    }
    await sleep(CONFIRM_POLL_MS);
  }

  return { confirmed: false, slot: null, err: null };
}

function compactErr(err: unknown): string {
  try {
    if (Array.isArray(err)) {
      const instructionIndex = err[0];
      return `InstructionError[${instructionIndex}] ${JSON.stringify(err[1])}`;
    }
    return typeof err === "string" ? err : JSON.stringify(err);
  } catch {
    return String(err);
  }
}

function friendlyErr(raw: string): string {
  const has6002 = raw.includes("6002");
  const has6001 = raw.includes("6001");
  const firstLine = raw.slice(0, 120);
  if (has6002) {
    return `pump.fun rejected the trade (slippage exceeded, custom 6002). Raise slippage or retry immediately after re-quoting. (${firstLine})`;
  }
  if (has6001) {
    return `pump.fun rejected the trade (slippage exceeded, custom 6001). Raise slippage or retry.`;
  }
  return `Transaction rejected on-chain: ${firstLine}`;
}