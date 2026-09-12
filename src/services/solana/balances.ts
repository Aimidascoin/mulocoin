import { LAMPORTS_PER_SOL, PublicKey } from "@solana/web3.js";
import { getConnection } from "@/services/solana/connection";
import { MULOCOIN } from "@/lib/mulocoin";

export async function getSolBalance(
  publicKey: PublicKey
): Promise<number | null> {
  try {
    const lamports = await getConnection().getBalance(publicKey);
    return lamports / LAMPORTS_PER_SOL;
  } catch (err) {
    console.error("Failed to fetch SOL balance:", err);
    return null;
  }
}

export async function getTokenBalance(
  publicKey: PublicKey,
  mint: string
): Promise<number | null> {
  try {
    const mintPubkey = new PublicKey(mint);
    const { value } = await getConnection().getTokenAccountsByOwner(
      publicKey,
      { mint: mintPubkey }
    );
    let total = 0;
    for (const { pubkey } of value) {
      let balance: number | null = null;
      try {
        const { value: amount } = await getConnection().getTokenAccountBalance(pubkey);
        balance = amount.uiAmount ?? null;
      } catch (err) {
        console.error("Failed to read token account balance:", err);
      }
      if (balance !== null) total += balance;
    }
    return total;
  } catch (err) {
    console.error("Failed to fetch token balance:", err);
    return null;
  }
}

export async function getMuloBalance(
  publicKey: PublicKey
): Promise<number | null> {
  return getTokenBalance(publicKey, MULOCOIN.mint);
}