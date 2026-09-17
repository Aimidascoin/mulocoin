import { VersionedTransaction } from "@solana/web3.js";
import { assertServerOnly } from "@/lib/server-safe";
import {
  getJupiterUltraConfig,
  JUPITER_ULTRA_BASE_URL,
  JUPITER_ULTRA_TIMEOUT_MS,
} from "@/lib/jup-ultra-config";

assertServerOnly();

export class GatewayError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "GatewayError";
  }
}

export interface UltraOrderRequest {
  inputMint: string;
  outputMint: string;
  amount: number;
  taker: string;
  slippageBps: number;
}

export interface UltraOrderResult {
  serializedTxBase64: string;
  requestId: string;
  programIds: string[];
  payer: string;
  feeMint: string | null;
  feeBps: number | null;
  outAmount: number | null;
}

function ultraApiKey(): string {
  return process.env.JUPITER_ULTRA_API_KEY?.trim() ?? "";
}

function buildQuery(params: Record<string, string | number | undefined>): string {
  const urlEncoded = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null && String(value) !== "") {
      urlEncoded.set(key, String(value));
    }
  }
  return urlEncoded.toString();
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

function extractProgramIds(tx: VersionedTransaction): string[] {
  const keys = tx.message.staticAccountKeys;
  const programIds: string[] = [];
  const seen = new Set<string>();
  for (const instruction of tx.message.compiledInstructions) {
    const programId = keys[instruction.programIdIndex]?.toBase58();
    if (programId && !seen.has(programId)) {
      seen.add(programId);
      programIds.push(programId);
    }
  }
  return programIds;
}

const WSOL_MINT = "So11111111111111111111111111111111111111112";

export const JUPITER_QUOTE_BASE_URL = (
  process.env.JUPITER_QUOTE_BASE_URL || "https://quote-api.jup.ag/v6"
).replace(/\/+$/, "");

export interface JupiterQuoteInput {
  inputMint: string;
  outputMint: string;
  amount: number;
  slippageBps: number;
  swapMode?: "ExactIn" | "ExactOut";
}

export interface JupiterQuote {
  inAmount: string | null;
  outAmount: string;
  otherAmountThreshold: string;
  priceImpactPct: string;
  routeCount: number;
}

export async function fetchJupiterQuote(
  input: JupiterQuoteInput
): Promise<JupiterQuote> {
  const query = buildQuery({
    inputMint: input.inputMint,
    outputMint: input.outputMint,
    amount: input.amount,
    slippageBps: input.slippageBps,
    swapMode: input.swapMode ?? "ExactIn",
    onlyDirectRoutes: "false",
  });

  const res = await fetch(`${JUPITER_QUOTE_BASE_URL}/quote?${query}`, {
    method: "GET",
    cache: "no-store",
    signal: AbortSignal.timeout(JUPITER_ULTRA_TIMEOUT_MS),
    headers: { Accept: "application/json" },
  });

  const text = await res.text();

  if (!res.ok) {
    const message =
      tryParseErrorBody(text) ??
      `Jupiter quote API error (HTTP ${res.status}).`;
    throw new GatewayError(message);
  }

  const json = (() => {
    try {
      return JSON.parse(text) as Record<string, unknown>;
    } catch {
      return null;
    }
  })();

  if (!json) {
    throw new GatewayError("Jupiter quote API returned an invalid response.");
  }

  const inAmount = typeof json.inAmount === "string" ? json.inAmount : null;
  const outAmount = typeof json.outAmount === "string" ? json.outAmount : null;
  const otherAmountThreshold =
    typeof json.otherAmountThreshold === "string"
      ? json.otherAmountThreshold
      : null;
  const priceImpactPct =
    typeof json.priceImpactPct === "string" ? json.priceImpactPct : null;

  if (!outAmount || !otherAmountThreshold) {
    const reason =
      typeof json.error === "string"
        ? json.error
        : "Jupiter returned no executable swap route for this pair. The token may not be live on a DEX pool yet.";
    throw new GatewayError(reason);
  }

  return {
    inAmount,
    outAmount,
    otherAmountThreshold,
    priceImpactPct: priceImpactPct ?? "0",
    routeCount: typeof (json as { routes?: unknown[] }).routes?.length === "number"
      ? (json as { routes?: unknown[] }).routes!.length
      : 0,
  };
}

export { WSOL_MINT };

export async function requestUltraOrder(
  request: UltraOrderRequest
): Promise<UltraOrderResult> {
  const config = getJupiterUltraConfig();
  if (!config.configured) {
    throw new GatewayError(
      config.apiKeyMissing
        ? "Jupiter Ultra API key is not configured."
        : "Jupiter Ultra referral account is not configured."
    );
  }

  const query = buildQuery({
    inputMint: request.inputMint,
    outputMint: request.outputMint,
    amount: request.amount,
    taker: request.taker,
    referralAccount: config.referralAccount,
    referralFee: config.referralFeeBps,
    slippageBps: request.slippageBps,
  });

  const res = await fetch(`${JUPITER_ULTRA_BASE_URL}/order?${query}`, {
    method: "GET",
    cache: "no-store",
    signal: AbortSignal.timeout(JUPITER_ULTRA_TIMEOUT_MS),
    headers: { "x-api-key": ultraApiKey() },
  });

  const text = await res.text();

  if (!res.ok) {
    const message =
      tryParseErrorBody(text) ?? `Jupiter Ultra gateway error (HTTP ${res.status}).`;
    throw new GatewayError(message);
  }

  const json = (() => {
    try {
      return JSON.parse(text) as Record<string, unknown>;
    } catch {
      return null;
    }
  })();

  if (!json) {
    throw new GatewayError("Jupiter Ultra returned an invalid response.");
  }

  const serializedTxBase64 =
    typeof json.transaction === "string" ? json.transaction : null;
  if (!serializedTxBase64) {
    const reason =
      typeof json.error === "string"
        ? json.error
        : "Jupiter Ultra returned no transaction.";
    throw new GatewayError(reason);
  }

  let tx: VersionedTransaction;
  try {
    tx = VersionedTransaction.deserialize(Buffer.from(serializedTxBase64, "base64"));
  } catch {
    throw new GatewayError("Jupiter Ultra returned an invalid transaction.");
  }

  const payer = tx.message.staticAccountKeys[0]?.toBase58() ?? "";
  if (!payer) {
    throw new GatewayError("Jupiter Ultra transaction has no fee payer.");
  }

  const requestId = typeof json.requestId === "string" ? json.requestId : "";
  const feeMint = typeof json.feeMint === "string" ? json.feeMint : null;
  const feeBps = typeof json.feeBps === "number" ? json.feeBps : null;
  const outAmount =
    typeof json.outAmount === "number"
      ? json.outAmount
      : typeof json.outAmount === "string"
        ? Number(json.outAmount)
        : null;

  return {
    serializedTxBase64,
    requestId,
    programIds: extractProgramIds(tx),
    payer,
    feeMint,
    feeBps,
    outAmount,
  };
}

export async function probeUltraReachable(): Promise<boolean> {
  const config = getJupiterUltraConfig();
  if (!config.configured) return false;
  try {
    const res = await fetch(`${JUPITER_ULTRA_BASE_URL}/fees`, {
      method: "GET",
      cache: "no-store",
      signal: AbortSignal.timeout(8000),
      headers: { "x-api-key": ultraApiKey() },
    });
    return res.status >= 100 && res.status < 500;
  } catch {
    return false;
  }
}