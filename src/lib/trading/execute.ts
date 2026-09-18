import {
  VersionedTransaction,
  Connection,
  MessageV0,
} from "@solana/web3.js";
import { normalizeTransaction } from "@/lib/trading/bytes";
import { isSolflareAdapter } from "@/lib/wallet/solflare-safe";

export interface TradeExecutionResult {
  signature: string;
  broadcast: string;
  confirmed: boolean;
}

export interface TradeExecutionDeps {
  connection: Connection;
  signTransaction?: (transaction: VersionedTransaction) => Promise<VersionedTransaction>;
  sendTransaction: (transaction: VersionedTransaction, connection: Connection) => Promise<string>;
  fetch: typeof globalThis.fetch;
  wallet: string;
}

export interface ExecuteTradeParams {
  side: "buy" | "sell";
  amount: number;
  slippage: number;
  mint: string;
  deps: TradeExecutionDeps;
}

export function toErrorMessage(err: unknown): string {
  if (err instanceof Error && err.message) return err.message;
  return String(err ?? "Unknown wallet error.");
}

export const TRADE_TIMEOUT_MS = 180_000;

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(
      () =>
        reject(
          new Error(
            "Your wallet approval is taking too long. If a Solana transaction is failing, retry with a fresh amount or a slightly higher slippage."
          )
        ),
      ms
    );
    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (err) => {
        clearTimeout(timer);
        reject(err);
      }
    );
  });
}

async function serviceFetch(
  deps: TradeExecutionDeps,
  label: string,
  url: string,
  init?: RequestInit
): Promise<Response> {
  try {
    return await deps.fetch.call(globalThis, url, init);
  } catch (err) {
    const detail = err instanceof Error ? err.message : String(err);
    console.error(`[execute] ${label} network error:`, url, err);
    throw new Error(
      `${label} could not reach the trading API (${url}) — ${detail}. ` +
        `Check that the dashboard server is running and reachable from this browser.`
    );
  }
}

async function fetchQuote(params: ExecuteTradeParams): Promise<unknown> {
  const { side, amount, slippage, mint, deps } = params;
  const wallet = deps.wallet;
  const res = await serviceFetch(
    deps,
    "Quote request",
    `/api/quote?side=${side}&amount=${amount}&mint=${mint}&slippage=${slippage}&wallet=${wallet}`,
    { cache: "no-store" }
  );
  const json = (await res.json().catch(() => null)) as {
    success?: boolean;
    error?: string;
    data?: { status?: string; reason?: string } | null;
  } | null;
  if (!json?.success || json.data?.status !== "ready") {
    const message =
      json?.data?.reason ?? json?.error ?? "Could not obtain a fresh quote.";
    console.error("[execute] quote failed:", params, json);
    throw new Error(`Quote failed — ${message}`);
  }
  return json.data;
}

async function prepareTrade(
  params: ExecuteTradeParams,
  quote: unknown
): Promise<string> {
  const { side, amount, slippage, mint, deps } = params;
  const wallet = deps.wallet;
  const res = await serviceFetch(deps, "Prepare request", "/api/trade/prepare", {
    method: "POST",
    cache: "no-store",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      side,
      amount,
      mint,
      slippage,
      wallet,
      quote,
    }),
  });
  const json = (await res.json().catch(() => null)) as {
    success?: boolean;
    data?: {
      status?: string;
      serializedTxBase64?: string | null;
      reason?: string;
    } | null;
  } | null;
  const serialized = json?.data?.serializedTxBase64;
  if (json?.data?.status !== "ready" || !serialized) {
    const message = json?.data?.reason ?? "Transaction preparation failed.";
    console.error("[execute] prepare failed:", json);
    throw new Error(`Prepare failed — ${message}`);
  }
  return serialized;
}

async function submitSignedTx(
  deps: TradeExecutionDeps,
  signedTxBase64: string
): Promise<{ signature: string; broadcast: string; confirmed: boolean; err?: string | null }> {
  const res = await serviceFetch(deps, "Submit request", "/api/trade/submit", {
    method: "POST",
    cache: "no-store",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      signedTxBase64,
      wallet: deps.wallet,
    }),
  });
  const json = (await res.json().catch(() => null)) as {
    success?: boolean;
    data?: {
      status?: string;
      signature?: string;
      broadcast?: string;
      confirmed?: boolean;
      err?: string | null;
    } | null;
    error?: string;
  } | null;
  if (
    json?.success &&
    json.data?.status === "submitted" &&
    json.data.signature
  ) {
    return {
      signature: json.data.signature,
      broadcast: json.data.broadcast ?? "server",
      confirmed: Boolean(json.data.confirmed),
      err: json.data.err ?? null,
    };
  }
  throw new Error(json?.error ?? "Server broadcast failed; retrying raw broadcast.");
}

async function walletBroadcast(
  deps: TradeExecutionDeps,
  transaction: VersionedTransaction
): Promise<TradeExecutionResult> {
  const signature = await deps.sendTransaction(transaction, deps.connection);
  try {
    await deps.connection.confirmTransaction(signature, "confirmed");
    return { signature, broadcast: "client", confirmed: true };
  } catch {
    return { signature, broadcast: "client", confirmed: false };
  }
}

async function rawResend(
  deps: TradeExecutionDeps,
  signedTxBase64: string
): Promise<TradeExecutionResult> {
  const rawBytes = Buffer.from(signedTxBase64, "base64");
  const signature = await deps.connection.sendRawTransaction(rawBytes, {
    skipPreflight: true,
    preflightCommitment: "confirmed",
  });
  try {
    await deps.connection.confirmTransaction(signature, "confirmed");
    return { signature, broadcast: "rpc-fallback", confirmed: true };
  } catch {
    return { signature, broadcast: "rpc-fallback", confirmed: false };
  }
}

function isZeroSignature(signature: Uint8Array | null | undefined): boolean {
  return !signature || signature.length !== 64 || [...signature].every((byte) => byte === 0);
}

export async function refreshBlockhash(
  deps: TradeExecutionDeps,
  transaction: VersionedTransaction
): Promise<VersionedTransaction> {
  const message = transaction.message;
  if (message.version !== 0) return transaction;
  try {
    const latest = await deps.connection.getLatestBlockhash("confirmed");
    if (!latest?.blockhash || latest.blockhash === message.recentBlockhash) {
      return transaction;
    }
    const v0 = message as MessageV0;
    const refreshed = new MessageV0({
      header: v0.header,
      staticAccountKeys: v0.staticAccountKeys,
      recentBlockhash: latest.blockhash,
      compiledInstructions: v0.compiledInstructions,
      addressTableLookups: v0.addressTableLookups,
    });
    return new VersionedTransaction(
      refreshed,
      transaction.signatures.map(() => new Uint8Array(64))
    );
  } catch {
    return transaction;
  }
}

export type WalletSigner = NonNullable<TradeExecutionDeps["signTransaction"]>;

export type WalletSender = TradeExecutionDeps["sendTransaction"];

/**
 * Solflare's wallet stack (`wallet-adapter-solflare` 0.6.34 →
 * `@solflare-wallet/sdk` 1.4.2) transport is a base58 string:
 * `WebAdapter.signTransaction` runs `bs58.encode(transaction)` on whatever it
 * is handed. `bs58.encode` only accepts bytes — passing a
 * VersionedTransaction/Transaction object throws `TypeError: Expected Buffer`
 * before the wallet extension is ever reached. Phantom's injected provider
 * deserializes the object itself, so it works with the object unchanged.
 *
 * This wrapper serializes the versioned transaction to bytes for Solflare and
 * converts the returned signed bytes back into a VersionedTransaction so the
 * rest of the pipeline is identical for every wallet.
 */
export function createWalletSigner(
  signTransaction: WalletSigner,
  adapterName: string | undefined
): WalletSigner {
  if (!isSolflareAdapter(adapterName)) return signTransaction;
  return async (transaction: VersionedTransaction) => {
    const serialized = transaction.serialize();
    const result = (await signTransaction(
      serialized as unknown as VersionedTransaction
    )) as unknown;
    if (result instanceof Uint8Array) {
      return VersionedTransaction.deserialize(Uint8Array.from(result));
    }
    return result as VersionedTransaction;
  };
}

export function createWalletSender(
  sendTransaction: WalletSender,
  adapterName: string | undefined
): WalletSender {
  if (!isSolflareAdapter(adapterName)) return sendTransaction;
  // The Solflare SDK's signAndSendTransaction transport is also base58 bytes
  // only; handing it a serialized-V0 byte slice trips the adapter's legacy
  // Transaction.from() path and silently corrupts the message. Broadcasting
  // an unsigned transaction is simply not possible through this wallet, so
  // fail loudly instead of submitting garbage.
  return async () => {
    throw new Error(
      "This wallet does not support broadcasting an unsigned transaction. Approve the signing prompt to continue."
    );
  };
}

export function assembleSignedTx(
  transaction: VersionedTransaction,
  signatures: readonly (Uint8Array | null)[] | undefined
): Uint8Array {
  const message = Buffer.from(transaction.message.serialize());
  const count = transaction.message.header.numRequiredSignatures;
  if (!signatures || signatures.length < count) {
    throw new Error("The wallet returned too few signatures.");
  }
  const out = Buffer.alloc(1 + count * 64 + message.length);
  out[0] = count;
  for (let index = 0; index < count; index++) {
    const signature = signatures[index];
    if (isZeroSignature(signature)) {
      throw new Error("The wallet returned a transaction without a signature.");
    }
    Buffer.from(signature as Uint8Array).copy(out, 1 + index * 64);
  }
  message.copy(out, 1 + count * 64);
  return out;
}

export async function executeTrade(
  params: ExecuteTradeParams
): Promise<TradeExecutionResult> {
  const { deps } = params;

  const quote = await fetchQuote(params);
  const serializedBase64 = await prepareTrade(params, quote);

  const transaction = VersionedTransaction.deserialize(
    Buffer.from(serializedBase64, "base64")
  );
  const normalized = normalizeTransaction(transaction);
  const ready = await refreshBlockhash(deps, normalized);

  if (typeof deps.signTransaction === "function") {
    const walletErrors: string[] = [];
    let signedTxBase64: string | null = null;
    try {
      const signed = await deps.signTransaction(ready);
      if (isZeroSignature(signed.signatures?.[0])) {
        throw new Error("The wallet returned a transaction without a signature.");
      }
      try {
        signedTxBase64 = Buffer.from(signed.serialize()).toString("base64");
      } catch {
        signedTxBase64 = Buffer.from(
          assembleSignedTx(ready, signed.signatures)
        ).toString("base64");
      }
    } catch (signErr) {
      console.error("[execute] sign failed:", signErr);
      walletErrors.push(toErrorMessage(signErr));
    }

    if (signedTxBase64) {
      try {
        const submitted = await submitSignedTx(deps, signedTxBase64);
        if (submitted.err) {
          throw new Error(submitted.err);
        }
        return {
          signature: submitted.signature,
          broadcast: submitted.broadcast,
          confirmed: submitted.confirmed,
        };
      } catch (submitErr) {
        // The transaction is already signed — do NOT ask the wallet to sign
        // again (that produces a second approval prompt and a failure loop).
        // Resend the exact signed bytes once via our RPC as a fallback.
        try {
          return await rawResend(deps, signedTxBase64);
        } catch (rawErr) {
          throw new Error(
            `Submit failed: ${toErrorMessage(submitErr)} · raw broadcast failed: ${toErrorMessage(rawErr)}`
          );
        }
      }
    }

    // signTransaction threw — only now fall back to sendTransaction, which
    // presents exactly one wallet approval.
    try {
      return await walletBroadcast(deps, ready);
    } catch (walletErr) {
      throw new Error(
        `${walletErrors[0] ?? "The wallet did not sign the transaction."} · ${toErrorMessage(walletErr)}`
      );
    }
  }

  return walletBroadcast(deps, ready);
}

export function executeTradeWithTimeout(
  params: ExecuteTradeParams,
  ms = TRADE_TIMEOUT_MS
): Promise<TradeExecutionResult> {
  return withTimeout(executeTrade(params), ms);
}