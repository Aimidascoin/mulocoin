import { VersionedTransaction } from "@solana/web3.js";
import bs58 from "bs58";
import { normalizeTransaction } from "@/lib/trading/bytes";
import { assertServerOnly } from "@/lib/server-safe";
import { getServerConnection } from "@/services/solana/server";

assertServerOnly();

export class GatewayError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "GatewayError";
  }
}

export const PUMPAPI_BASE_URL = (
  process.env.PUMPAPI_BASE_URL || "https://api.pumpapi.io"
).replace(/\/+$/, "");

export const PUMPAPI_TIMEOUT_MS = 15_000;

export interface PumpApiLocalTradeRequest {
  publicKey: string;
  action: "buy" | "sell";
  mint: string;
  amount: number | string;
  denominatedInQuote: "true" | "false";
  slippage: number;
  priorityFee?: number;
  partnerAddress?: string;
  partnerFeeRatio?: number;
}

export interface PreparedPumpApiTrade {
  serializedTxBase64: string;
  programIds: string[];
  payer: string | null;
}

export interface SubmitResult {
  signature: string;
  routedVia: "jito" | "rpc";
}

const JITO_BLOCK_ENGINE_URL =
  "https://mainnet.block-engine.jito.wtf/api/v1/transactions";

export function parseSignedTx(signedTxBase64: string): {
  transaction: VersionedTransaction;
  signature: string;
  payer: string;
} {
  let transaction: VersionedTransaction;
  try {
    transaction = VersionedTransaction.deserialize(
      Buffer.from(signedTxBase64, "base64")
    );
  } catch {
    throw new GatewayError("Invalid signed transaction encoding.");
  }

  const payer = transaction.message.staticAccountKeys[0]?.toBase58();
  if (!payer) {
    throw new GatewayError("Signed transaction has no fee payer.");
  }

  const rawSignature = transaction.signatures[0];
  if (!rawSignature || [...rawSignature].every((byte) => byte === 0)) {
    throw new GatewayError("Transaction is not signed.");
  }

  return {
    transaction,
    signature: bs58.encode(rawSignature),
    payer,
  };
}

export async function submitSignedTransaction(
  signedTxBase64: string
): Promise<SubmitResult> {
  parseSignedTx(signedTxBase64);

  try {
    const jitoRes = await fetch(JITO_BLOCK_ENGINE_URL, {
      method: "POST",
      cache: "no-store",
      signal: AbortSignal.timeout(PUMPAPI_TIMEOUT_MS),
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        jsonrpc: "2.0",
        id: 1,
        method: "sendTransaction",
        params: [
          signedTxBase64,
          {
            encoding: "base64",
            preflightCommitment: "confirmed",
            skipPreflight: true,
          },
        ],
      }),
    });

    const jitoJson = (await jitoRes.json().catch(() => null)) as {
      result?: string;
      error?: { message?: string } | null;
    } | null;

    if (
      jitoRes.ok &&
      jitoJson?.result &&
      !jitoJson.error &&
      jitoJson.result.length >= 64
    ) {
      return { signature: jitoJson.result, routedVia: "jito" };
    }
  } catch {
    // fall through to the resilient RPC broadcast
  }

  const sent = await getServerConnection().sendEncodedTransaction(
    signedTxBase64,
    {
      skipPreflight: true,
      preflightCommitment: "processed",
      maxRetries: 3,
    }
  );
  return { signature: sent, routedVia: "rpc" };
}

function tryParseErrorBody(text: string): string | null {
  const trimmed = text.trim();
  if (!trimmed.startsWith("{")) return null;
  try {
    const json = JSON.parse(trimmed) as {
      err?: unknown;
      error?: unknown;
      message?: unknown;
    } | null;
    if (!json) return null;
    const err = json.err ?? json.error ?? json.message;
    if (typeof err === "string" && err !== "") return err;
    return null;
  } catch {
    return null;
  }
}

export async function requestUnsignedTrade(
  request: PumpApiLocalTradeRequest
): Promise<PreparedPumpApiTrade> {
  const res = await fetch(`${PUMPAPI_BASE_URL}`, {
    method: "POST",
    cache: "no-store",
    signal: AbortSignal.timeout(PUMPAPI_TIMEOUT_MS),
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(request),
  });

  const buffer = Buffer.from(await res.arrayBuffer());
  const text = buffer.toString("utf8");

  if (!res.ok) {
    const message =
      tryParseErrorBody(text) ?? `Trading gateway error (HTTP ${res.status}).`;
    throw new GatewayError(message);
  }

  if (text.startsWith("{")) {
    const message = tryParseErrorBody(text);
    if (message) throw new GatewayError(message);
  }

  let txBytes: Uint8Array;
  if (text.startsWith("[")) {
    try {
      const arr = JSON.parse(text) as string[];
      if (!Array.isArray(arr) || arr.length === 0) {
        throw new GatewayError("Trading gateway returned an empty transaction bundle.");
      }
      txBytes = Buffer.from(arr[0], "base64");
    } catch (err) {
      if (err instanceof GatewayError) throw err;
      throw new GatewayError("Trading gateway returned an invalid bundle payload.");
    }
  } else {
    txBytes = buffer;
  }

  let tx: VersionedTransaction;
  try {
    tx = VersionedTransaction.deserialize(txBytes);
  } catch {
    throw new GatewayError("Trading gateway returned an invalid transaction.");
  }

  const normalized = normalizeTransaction(tx);

  const keys = normalized.message.staticAccountKeys;
  const payer = keys[0]?.toBase58() ?? null;
  if (payer !== request.publicKey) {
    throw new GatewayError(
      "Trading gateway built a transaction for a different wallet."
    );
  }

  const programIds: string[] = [];
  const seen = new Set<string>();
  for (const instruction of normalized.message.compiledInstructions) {
    const programId = keys[instruction.programIdIndex]?.toBase58();
    if (programId && !seen.has(programId)) {
      seen.add(programId);
      programIds.push(programId);
    }
  }

  return {
    serializedTxBase64: Buffer.from(normalized.serialize()).toString("base64"),
    programIds,
    payer,
  };
}

export async function probeGatewayReachable(): Promise<boolean> {
  try {
    const res = await fetch(`${PUMPAPI_BASE_URL}`, {
      method: "POST",
      cache: "no-store",
      signal: AbortSignal.timeout(8000),
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        publicKey:
          "7GtSarEHjTJ6RC7L2bYfkNr5SXMBy98Kp7fr971apEPG",
        action: "buy",
        mint: "CrW8SUAiL7hvCTkKL4esWyTE5XiqANZZo5sW3GXQpump",
        amount: 0.000001,
        denominatedInQuote: "true",
        slippage: 20,
      }),
    });
    return res.status >= 100;
  } catch {
    return false;
  }
}