import { Transaction } from "@solana/web3.js";

/**
 * Solflare's wallet SDK (`@solflare-wallet/sdk` WebAdapter) serializes any
 * transaction it is handed with `bs58.encode(transaction)`. `bs58.encode`
 * only accepts bytes — passing a Transaction/VersionedTransaction object
 * throws `TypeError: Expected Buffer` before the wallet extension runs.
 * Phantom-like injected providers deserialize the object themselves, so they
 * are happy with the original object.
 */
export function isSolflareAdapter(
  name: string | null | undefined
): boolean {
  return /solflare/i.test(name ?? "");
}

export type AnySigner = (transaction: unknown) => Promise<unknown>;

/**
 * Sign a serialized transaction (base64) with any wallet adapter, feeding
 * Solflare raw bytes and every other wallet the reconstructed legacy
 * Transaction. Returns the signed transaction serialized back to base64 so
 * both server-side submit paths share one payload format.
 */
export async function signSerializedBase64(
  sign: AnySigner,
  adapterName: string | null | undefined,
  base64: string
): Promise<string> {
  if (isSolflareAdapter(adapterName)) {
    const result = await sign(Buffer.from(base64, "base64"));
    if (result instanceof Uint8Array) {
      return Buffer.from(result).toString("base64");
    }
    return Buffer.from(
      (result as { serialize(): Uint8Array }).serialize()
    ).toString("base64");
  }
  const tx = Transaction.from(Buffer.from(base64, "base64"));
  const signed = (await sign(tx)) as Transaction;
  return signed.serialize().toString("base64");
}