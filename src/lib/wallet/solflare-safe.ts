import { Transaction } from "@solana/web3.js";

/**
 * Solflare's wallet stack (`wallet-adapter-solflare` → `@solflare-wallet/sdk`
 * default `Solflare` class) signs a Transaction / VersionedTransaction OBJECT:
 * the SDK serializes it internally via `transaction.serialize()`, hands the
 * bytes to the extension adapter, and returns a freshly deserialized signed
 * object. Phantom-like injected providers deserialize the object themselves,
 * so they also expect the object unchanged.
 *
 * Feeding either wallet raw bytes breaks the contract: the SDK calls
 * `transaction.serialize()` on the byte array and throws
 * `e.serialize is not a function`. Muva's prepare stage returns a serialized
 * legacy Transaction, so the object is rebuilt with `Transaction.from` for
 * every wallet and the returned signed object is serialized back to base64.
 */
export function isSolflareAdapter(
  name: string | null | undefined
): boolean {
  return /solflare/i.test(name ?? "");
}

export type AnySigner = (transaction: unknown) => Promise<unknown>;

/**
 * Sign a serialized transaction (base64) with any wallet adapter, feeding every
 * wallet the reconstructed legacy Transaction object. Returns the signed
 * transaction serialized back to base64 so both server-side submit paths share
 * one payload format.
 */
export async function signSerializedBase64(
  sign: AnySigner,
  _adapterName: string | null | undefined,
  base64: string
): Promise<string> {
  const tx = Transaction.from(Buffer.from(base64, "base64"));
  const signed = (await sign(tx)) as Transaction;
  return signed.serialize().toString("base64");
}