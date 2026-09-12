import { assertServerOnly } from "@/lib/server-safe";
import { Connection, PublicKey, LAMPORTS_PER_SOL } from "@solana/web3.js";
import { getServerConnection, getServerRpcUrls } from "@/services/solana/server";
import { MULOCOIN } from "@/lib/mulocoin";
import { MUVA } from "@/lib/muva";
import { MAINNET_GENESIS_HASH } from "@/lib/constants";

assertServerOnly();

function isRetryable(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err);
  return (
    msg.includes("403") ||
    msg.includes("429") ||
    /ECONN|ENOTFOUND|ETIMEDOUT|fetch failed|socket hang up/i.test(msg)
  );
}

async function withRpcRotation<T>(fn: (c: Connection) => Promise<T>): Promise<T> {
  const urls = getServerRpcUrls();
  let lastErr: unknown = null;
  for (const url of urls) {
    try {
      return await fn(new Connection(url, "confirmed"));
    } catch (err) {
      lastErr = err;
      if (!isRetryable(err)) throw err;
    }
  }
  throw lastErr ?? new Error("All RPC endpoints failed.");
}

export async function fetchWalletSnapshot(
  address: string
): Promise<{
  address: string;
  solBalance: number | null;
  muloBalance: number | null;
  muloTokenAccount: string | null;
  muvaBalance: number | null;
  muvaTokenAccount: string | null;
  mintVerified: boolean;
  network: "mainnet-beta" | "wrong-network" | "unknown";
}> {
  const connection = getServerConnection();
  const pubkey = new PublicKey(address);

  let network: "mainnet-beta" | "wrong-network" | "unknown" = "unknown";
  try {
    const genesisHash = await connection.getGenesisHash();
    network = genesisHash === MAINNET_GENESIS_HASH ? "mainnet-beta" : "wrong-network";
  } catch (err) {
    console.error("Failed to verify network:", err);
  }

  let solBalance: number | null = null;
  try {
    const lamports = await connection.getBalance(pubkey);
    solBalance = lamports / LAMPORTS_PER_SOL;
  } catch (err) {
    console.error("Failed to read SOL balance:", err);
  }

  let muloBalance: number | null = null;
  let muloTokenAccount: string | null = null;
  try {
    const { value } = await withRpcRotation((c) =>
      c.getTokenAccountsByOwner(pubkey, {
        mint: new PublicKey(MULOCOIN.mint),
      })
    );
    const tokenAccounts = value.map((item) => item.pubkey.toBase58());
    muloTokenAccount = tokenAccounts[0] ?? null;
    let total = 0;
    for (const tokenAccount of tokenAccounts) {
      try {
        const { value: amount } = await withRpcRotation((c) =>
          c.getTokenAccountBalance(new PublicKey(tokenAccount))
        );
        total += amount.uiAmount ?? 0;
      } catch (err) {
        console.error("Failed to read MULO token account balance:", err);
      }
    }
    muloBalance = total;
  } catch (err) {
    console.error("Failed to read MULO balance:", err);
  }

  let muvaBalance: number | null = null;
  let muvaTokenAccount: string | null = null;
  try {
    const { value } = await withRpcRotation((c) =>
      c.getTokenAccountsByOwner(pubkey, {
        mint: new PublicKey(MUVA.mint),
      })
    );
    const tokenAccounts = value.map((item) => item.pubkey.toBase58());
    muvaTokenAccount = tokenAccounts[0] ?? null;
    let total = 0;
    for (const tokenAccount of tokenAccounts) {
      try {
        const { value: amount } = await withRpcRotation((c) =>
          c.getTokenAccountBalance(new PublicKey(tokenAccount))
        );
        total += amount.uiAmount ?? 0;
      } catch (err) {
        console.error("Failed to read MUVA token account balance:", err);
      }
    }
    muvaBalance = total;
  } catch (err) {
    console.error("Failed to read MUVA balance:", err);
  }

  return {
    address,
    solBalance,
    muloBalance,
    muloTokenAccount,
    muvaBalance,
    muvaTokenAccount,
    mintVerified: true,
    network,
  };
}