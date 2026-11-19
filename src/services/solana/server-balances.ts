import { assertServerOnly } from "@/lib/server-safe";
import { Connection, PublicKey, LAMPORTS_PER_SOL } from "@solana/web3.js";
import { getServerConnection, getServerRpcUrls } from "@/services/solana/server";
import { MULOCOIN } from "@/lib/mulocoin";
import { MUVA } from "@/lib/muva";
import { MAINNET_GENESIS_HASH } from "@/lib/constants";
import { getLiquidStakingAdapter } from "@/services/liquid-staking";
import type { LiquidStakingProviderId } from "@/lib/liquid-staking/types";

assertServerOnly();

const RPC_CALL_TIMEOUT_MS = 5_000;
const SNAPSHOT_TIMEOUT_MS = 12_000;
const LIQUID_READ_TIMEOUT_MS = 6_000;

export interface WalletSnapshotData {
  address: string;
  /** Spendable (native) SOL in the wallet. */
  solBalance: number | null;
  /** SOL equivalent of the wallet's mSOL. */
  marinadeStakedSol: number | null;
  /** SOL equivalent of the wallet's JitoSOL. */
  jitoStakedSol: number | null;
  /** mSOL + JitoSOL expressed in SOL. Null only when neither read succeeded. */
  liquidStakedSol: number | null;
  /** Native + liquid-staked SOL. Null when any component is unknown. */
  totalSol: number | null;
  muloBalance: number | null;
  muloTokenAccount: string | null;
  muvaBalance: number | null;
  muvaTokenAccount: string | null;
  mintVerified: boolean;
  network: "mainnet-beta" | "wrong-network" | "unknown";
}

function isRetryable(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err);
  return (
    msg.includes("403") ||
    msg.includes("429") ||
    /ECONN|ENOTFOUND|ETIMEDOUT|timed out|fetch failed|socket hang up/i.test(msg)
  );
}

/** Bound every RPC attempt so one stalled endpoint cannot hang the response. */
function withTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer: ReturnType<typeof setTimeout> = setTimeout(
      () => reject(new Error(`${label} timed out after ${ms}ms`)),
      ms
    );
    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (err: unknown) => {
        clearTimeout(timer);
        reject(err);
      }
    );
  });
}

async function withRpcRotation<T>(fn: (c: Connection) => Promise<T>): Promise<T> {
  const urls = getServerRpcUrls();
  let lastErr: unknown = null;
  for (const url of urls) {
    try {
      return await withTimeout(
        fn(
          new Connection(url, {
            commitment: "confirmed",
            // withRpcRotation rotates endpoints on 429; web3.js's built-in
            // 5x backoff would add ~7.5s per call on top of that.
            disableRetryOnRateLimit: true,
          })
        ),
        RPC_CALL_TIMEOUT_MS,
        "RPC request"
      );
    } catch (err) {
      lastErr = err;
      if (!isRetryable(err)) throw err;
    }
  }
  throw lastErr ?? new Error("All RPC endpoints failed.");
}

async function readNetwork(connection: Connection): Promise<WalletSnapshotData["network"]> {
  try {
    const hash = await withTimeout(
      connection.getGenesisHash(),
      RPC_CALL_TIMEOUT_MS,
      "getGenesisHash"
    );
    return hash === MAINNET_GENESIS_HASH ? "mainnet-beta" : "wrong-network";
  } catch (err) {
    console.error("Failed to verify network:", err);
    return "unknown";
  }
}

async function readSolBalance(
  connection: Connection,
  pubkey: PublicKey
): Promise<number | null> {
  try {
    const lamports = await withTimeout(
      connection.getBalance(pubkey),
      RPC_CALL_TIMEOUT_MS,
      "getBalance"
    );
    return lamports / LAMPORTS_PER_SOL;
  } catch (err) {
    console.error("Failed to read SOL balance:", err);
    return null;
  }
}

async function readTokenBalance(
  owner: PublicKey,
  mint: PublicKey,
  label: string
): Promise<{ balance: number | null; account: string | null }> {
  try {
    const { value } = await withRpcRotation((c) =>
      c.getTokenAccountsByOwner(owner, { mint })
    );
    const accounts = value.map((item) => item.pubkey.toBase58());
    // Multiple token accounts for one mint are independent reads.
    const amounts = await Promise.all(
      accounts.map((tokenAccount) =>
        withRpcRotation((c) => c.getTokenAccountBalance(new PublicKey(tokenAccount)))
          .then(({ value: amount }) => amount.uiAmount ?? 0)
          .catch((err: unknown) => {
            console.error(`Failed to read ${label} token account balance:`, err);
            return 0;
          })
      )
    );
    return {
      balance: amounts.reduce((sum, n) => sum + n, 0),
      account: accounts[0] ?? null,
    };
  } catch (err) {
    console.error(`Failed to read ${label} balance:`, err);
    return { balance: null, account: null };
  }
}

/**
 * Read one liquid-staking position through the provider adapter. A failed read
 * returns null (unknown), never 0 — a stale RPC error must not make staked SOL
 * disappear from the wallet's saldo.
 */
async function readLiquidStakedSol(
  provider: LiquidStakingProviderId,
  wallet: string
): Promise<number | null> {
  try {
    const position = await withTimeout(
      getLiquidStakingAdapter(provider).getPosition({ network: "mainnet-beta", wallet }) as Promise<{ solEquivalent: number }>,
      LIQUID_READ_TIMEOUT_MS,
      `${provider} position`
    );
    return Number.isFinite(position.solEquivalent) ? position.solEquivalent : null;
  } catch (err) {
    console.error(`Failed to read ${provider} staked SOL:`, err);
    return null;
  }
}

export async function fetchWalletSnapshot(address: string): Promise<WalletSnapshotData> {
  const connection = getServerConnection();
  const pubkey = new PublicKey(address);

  // These reads are independent. Running them together keeps one slow RPC call
  // from adding its latency to every other reading in the snapshot.
  const work = Promise.all([
    readNetwork(connection),
    readSolBalance(connection, pubkey),
    readTokenBalance(pubkey, new PublicKey(MULOCOIN.mint), "MULO"),
    readTokenBalance(pubkey, new PublicKey(MUVA.mint), "MUVA"),
    // Liquid staked SOL lives in mSOL / JitoSOL token accounts, not in the
    // native balance. Include it so the wallet shows the user's real saldo.
    readLiquidStakedSol("marinade", address),
    readLiquidStakedSol("jito", address),
  ]);

  const [network, solBalance, mulo, muva, marinadeStakedSol, jitoStakedSol] = await withTimeout(
    work,
    SNAPSHOT_TIMEOUT_MS,
    "wallet snapshot"
  );

  const knownStakes = [marinadeStakedSol, jitoStakedSol].filter(
    (v): v is number => v !== null
  );
  const liquidStakedSol = knownStakes.length ? knownStakes.reduce((sum, v) => sum + v, 0) : null;
  const totalSol =
    solBalance !== null && marinadeStakedSol !== null && jitoStakedSol !== null
      ? solBalance + marinadeStakedSol + jitoStakedSol
      : null;

  return {
    address,
    solBalance,
    marinadeStakedSol,
    jitoStakedSol,
    liquidStakedSol,
    totalSol,
    muloBalance: mulo.balance,
    muloTokenAccount: mulo.account,
    muvaBalance: muva.balance,
    muvaTokenAccount: muva.account,
    mintVerified: true,
    network,
  };
}
