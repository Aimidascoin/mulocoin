import { getServerRpcUrls } from "@/services/solana/server";

const RPC_TIMEOUT_MS = 10_000;

export interface SignatureConfirmation {
  confirmed: boolean;
  slot: number | null;
  err: string | null;
}

interface RpcStatusRecord {
  err?: unknown;
  slot?: number | null;
  confirmationStatus?: string | null;
}

interface RpcStatusWrapper {
  value: RpcStatusRecord | null;
}

async function pollRpc(
  url: string,
  signature: string,
  timeoutMs: number
): Promise<
  | { ok: true; value: RpcStatusWrapper }
  | { ok: false; rateLimited: boolean }
> {
  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const response = await fetch(url, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          jsonrpc: "2.0",
          id: 1,
          method: "getSignatureStatuses",
          params: [[signature], { searchTransactionHistory: true }],
        }),
        signal: controller.signal,
      });
      const json = (await response.json().catch(() => null)) as {
        result?: { value?: RpcStatusRecord[] | null } | null;
      } | null;
      if (!json?.result?.value || json.result.value.length === 0) {
        return { ok: true, value: { value: null } };
      }
      return { ok: true, value: { value: json.result.value[0] } };
    } finally {
      clearTimeout(timeout);
    }
  } catch {
    return { ok: false, rateLimited: false };
  }
}

function friendlyErr(raw: string): string {
  const firstLine = raw.slice(0, 120);
  if (raw.includes("6002")) {
    return `pump.fun rejected the trade (slippage exceeded, custom 6002). Raise slippage or retry immediately after re-quoting. (${firstLine})`;
  }
  if (raw.includes("6001")) {
    return `pump.fun rejected the trade (slippage exceeded, custom 6001). Raise slippage or retry.`;
  }
  return `Transaction rejected on-chain: ${firstLine}`;
}

function compactErr(err: unknown): string {
  try {
    if (Array.isArray(err)) {
      const instructionIndex = err[0];
      return `InstructionError[${instructionIndex}] ${JSON.stringify(err[1])}`;
    }
    if (typeof err === "object" && err !== null) {
      const errKey = (err as { err?: unknown }).err;
      if (errKey !== undefined) return compactErr(errKey);
    }
    return typeof err === "string" ? err : JSON.stringify(err);
  } catch {
    return String(err);
  }
}

export async function pollSignatureConfirmation(
  signature: string,
  opts?: {
    maxPolls?: number;
    pollMs?: number;
    rpcUrls?: string[];
    rpcTimeoutMs?: number;
    overallBudgetMs?: number;
  }
): Promise<SignatureConfirmation> {
  const urls = opts?.rpcUrls ?? getServerRpcUrls();
  const maxPolls = opts?.maxPolls ?? 24;
  const pollMs = opts?.pollMs ?? 500;
  const rpcTimeoutMs = opts?.rpcTimeoutMs ?? RPC_TIMEOUT_MS;
  const overallBudgetMs = opts?.overallBudgetMs ?? 8_000;
  const startedAt = Date.now();

  for (let attempt = 0; attempt < maxPolls; attempt++) {
    const remaining = overallBudgetMs - (Date.now() - startedAt);
    if (remaining <= 0) break;

    const outcomes = await Promise.all(
      urls.map((url) => pollRpc(url, signature, Math.min(rpcTimeoutMs, remaining)))
    );

    let anyOk = false;
    for (const outcome of outcomes) {
      if (!outcome.ok) continue;
      anyOk = true;
      const value = outcome.value.value;
      if (value) {
        if (value.err) {
          return {
            confirmed: true,
            slot: value.slot ?? null,
            err: friendlyErr(compactErr(value.err)),
          };
        }
        if (
          value.confirmationStatus === "confirmed" ||
          value.confirmationStatus === "finalized"
        ) {
          return { confirmed: true, slot: value.slot ?? null, err: null };
        }
      }
    }

    // If every endpoint answered definitively (no error + no status yet),
    // the tx may still be propagating — keep polling until maxPolls.
    if (!anyOk) break;
    await new Promise((resolve) => setTimeout(resolve, pollMs));
  }

  return { confirmed: false, slot: null, err: null };
}