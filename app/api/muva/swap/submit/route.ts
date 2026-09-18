import { NextResponse } from "next/server";
import { PublicKey, Transaction } from "@solana/web3.js";
import { getServerConnection } from "@/services/solana/server";
import { EXPLORER_BASE_URL } from "@/lib/constants";
import { MUVA } from "@/lib/muva";
import { TRADE_MESSAGES } from "@/lib/trading/messages";

export const runtime = "nodejs";

const CONFIRM_POLL_MS = 500;
const CONFIRM_RPC_TIMEOUT_MS = 2_000;
const CONFIRM_BUDGET_MS = 8_000;

export async function POST(request: Request) {
  const body = (await request.json().catch(() => null)) as {
    signedTxBase64?: string;
    wallet?: string;
  } | null;

  if (!body || typeof body.signedTxBase64 !== "string") {
    return NextResponse.json(
      { success: false, error: "A signed transaction is required." },
      { status: 400 }
    );
  }

  try {
    new PublicKey(body.wallet ?? "");
  } catch {
    return NextResponse.json(
      { success: false, error: TRADE_MESSAGES.WALLET_REQUIRED },
      { status: 400 }
    );
  }

  let signedTx: Transaction;
  try {
    signedTx = Transaction.from(Buffer.from(body.signedTxBase64, "base64"));
  } catch {
    return NextResponse.json(
      { success: false, error: "The signed transaction could not be parsed." },
      { status: 400 }
    );
  }

  const payer = signedTx.feePayer?.toBase58();
  if (payer !== body.wallet) {
    return NextResponse.json(
      {
        success: false,
        error: "The signed transaction was built for a different wallet.",
      },
      { status: 400 }
    );
  }

  const walletSigned = signedTx.signatures.some(
    (s) => s.publicKey.toBase58() === body.wallet && s.signature !== null
  );
  if (!walletSigned) {
    return NextResponse.json(
      {
        success: false,
        error: "The wallet signature is missing from the transaction.",
      },
      { status: 400 }
    );
  }

  try {
    const connection = getServerConnection();
    const raw = Buffer.from(body.signedTxBase64, "base64");

    const signature = await connection.sendRawTransaction(raw, {
      preflightCommitment: "confirmed",
      maxRetries: 2,
    });

    const confirmation = await waitForConfirmation(signature);

    const explorerUrl = `${EXPLORER_BASE_URL}/tx/${signature}`;
    console.log(
      `[muva/swap/submit] sig=${signature} payer=${payer} confirmed=${confirmation.confirmed} slot=${confirmation.slot} err=${confirmation.err ?? "null"}`
    );

    if (confirmation.err) {
      return NextResponse.json(
        {
          success: false,
          error: `The MUVA pool rejected the swap. ${confirmation.err}`,
          data: { signature, confirmed: true, err: confirmation.err, explorerUrl },
        },
        { status: 400 }
      );
    }

    return NextResponse.json({
      success: true,
      data: {
        status: "submitted",
        signature,
        program: "meteora-dbc",
        network: "mainnet-beta",
        confirmed: confirmation.confirmed,
        slot: confirmation.slot,
        explorerUrl,
        pool: MUVA.pool,
      },
    });
  } catch (err) {
    const message = (err as Error)?.message ?? String(err);
    console.log(`[muva/swap/submit] ERROR :: ${message}`);
    return NextResponse.json(
      { success: false, error: submitFriendlyError(message) },
      { status: 400 }
    );
  }
}

function submitFriendlyError(raw: string): string {
  const map: Array<[RegExp, string]> = [
    [
      /transaction or blockhash|blockhash|expired/i,
      "The transaction expired. Tap swap again for a fresh quote.",
    ],
    [
      /insufficient|0x1/i,
      "The wallet does not have enough balance to settle this swap.",
    ],
    [
      /maximumamountout|slippage|price/i,
      "The price moved past your slippage limit. Tap swap again with a higher slippage or smaller amount.",
    ],
  ];
  for (const [pattern, hint] of map) {
    if (pattern.test(raw)) return `${hint} Raw error: ${raw.slice(0, 240)}`;
  }
  return `The swap could not be broadcast. ${raw.slice(0, 240)}`;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function withTimeout<T>(work: () => Promise<T>, ms: number): Promise<T | null> {
  return new Promise((resolve) => {
    let settled = false;
    const timer = setTimeout(() => {
      if (!settled) {
        settled = true;
        resolve(null);
      }
    }, ms);
    work()
      .then((value) => {
        if (!settled) {
          settled = true;
          clearTimeout(timer);
          resolve(value);
        }
      })
      .catch(() => {
        if (!settled) {
          settled = true;
          clearTimeout(timer);
          resolve(null);
        }
      });
  });
}

interface ConfirmationResult {
  confirmed: boolean;
  slot: number | null;
  err: string | null;
}

async function waitForConfirmation(signature: string): Promise<ConfirmationResult> {
  const connection = getServerConnection();
  const deadline = Date.now() + CONFIRM_BUDGET_MS;

  while (Date.now() < deadline) {
    const remaining = deadline - Date.now();
    const attempt = await withTimeout(() => pollOnce(connection, signature), Math.min(remaining, CONFIRM_RPC_TIMEOUT_MS));
    if (attempt) return attempt;
    await sleep(Math.min(CONFIRM_POLL_MS, Math.max(0, deadline - Date.now())));
  }

  return { confirmed: false, slot: null, err: null };
}

async function pollOnce(
  connection: ReturnType<typeof getServerConnection>,
  signature: string
): Promise<ConfirmationResult | null> {
  const status = await connection.getSignatureStatus(signature, {
    searchTransactionHistory: false,
  });
  const value = status?.value;
  if (!value) return null;
  if (value.err) {
    return {
      confirmed: true,
      slot: value.slot ?? null,
      err: compactErr(value.err),
    };
  }
  if (
    value.confirmationStatus === "confirmed" ||
    value.confirmationStatus === "finalized"
  ) {
    return { confirmed: true, slot: value.slot ?? null, err: null };
  }
  return null;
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