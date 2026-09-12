import { NextResponse } from "next/server";
import { PublicKey, Transaction } from "@solana/web3.js";
import { getServerConnection } from "@/services/solana/server";
import { EXPLORER_BASE_URL } from "@/lib/constants";

export const runtime = "nodejs";

const CONFIRM_POLL_MS = 500;
const CONFIRM_MAX_POLLS = 24;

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
  if (!body.wallet || !isValidPubkey(body.wallet)) {
    return NextResponse.json(
      { success: false, error: "A valid wallet address is required." },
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
      `[dbc/submit] sig=${signature} payer=${payer} confirmed=${confirmation.confirmed} slot=${confirmation.slot} err=${confirmation.err ?? "null"}`
    );

    if (confirmation.err) {
      return NextResponse.json(
        {
          success: false,
          error: `The Meteora DBC program rejected the transaction. ${confirmation.err}`,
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
        note: "The pool config was created on-chain. Next, launch a token on it: prepare a pool transaction (Step 4) that mints the supply and opens trading. Pool creation is signed by your wallet plus a mint keypair — no config signature is needed.",
      },
    });
  } catch (err) {
    const message = (err as Error)?.message ?? String(err);
    console.log(`[dbc/submit] ERROR :: ${message}`);
    return NextResponse.json(
      { success: false, error: friendlyError(message) },
      { status: 400 }
    );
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

function friendlyError(raw: string): string {
  const map: Array<[RegExp, string]> = [
    [
      /signer|unauthorized|fee.?claim/i,
      "The fee claimer or one of the required signers is invalid. The wallet paying rent must approve the fee-payer signature.",
    ],
    [
      /insufficient|0x1/i,
      "The payer wallet does not have enough SOL to cover rent + the pool creation fee.",
    ],
  ];
  for (const [pattern, hint] of map) {
    if (pattern.test(raw)) return `${hint} Raw error: ${raw.slice(0, 240)}`;
  }
  return `The Meteora DBC program rejected the transaction. ${raw.slice(0, 240)}`;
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