// Client-side confirmation for transactions the wallet has already signed and
// sent. A timeout, a 429 or a dropped RPC response must never be reported as a
// failed transaction when the signature actually landed on chain.
//
// web3.js has its own rate-limit retries disabled in this app, so a single
// failed confirmation call is common and expected. We confirm first, then fall
// back to asking the chain directly about the signature.

import type { Connection } from "@solana/web3.js";

export interface SentTransactionStatus {
  /** The signature is confirmed/finalized on chain. */
  confirmed: boolean;
  /** On-chain error, if the transaction landed but the program rejected it. */
  err: string | null;
}

function compactErr(err: unknown): string {
  try {
    const text = typeof err === "string" ? err : JSON.stringify(err);
    return text.length > 160 ? `${text.slice(0, 160)}…` : text;
  } catch {
    return String(err);
  }
}

/**
 * Wait for a sent signature, then verify against chain state before treating
 * it as failed. Only a real on-chain error counts as a failure.
 */
export async function confirmSentTransaction(
  connection: Connection,
  signature: string
): Promise<SentTransactionStatus> {
  try {
    const result = await connection.confirmTransaction(signature, "confirmed");
    if (result?.value?.err) return { confirmed: true, err: compactErr(result.value.err) };
    return { confirmed: true, err: null };
  } catch {
    // Timeout / RPC hiccup — check the signature itself before giving up.
  }

  try {
    const status = await connection.getSignatureStatus(signature, {
      searchTransactionHistory: true,
    });
    const value = status.value;
    if (!value) return { confirmed: false, err: null };
    if (value.err) return { confirmed: true, err: compactErr(value.err) };
    if (value.confirmationStatus === "confirmed" || value.confirmationStatus === "finalized") {
      return { confirmed: true, err: null };
    }
    return { confirmed: false, err: null };
  } catch {
    return { confirmed: false, err: null };
  }
}
