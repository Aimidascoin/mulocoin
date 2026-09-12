import { assertServerOnly } from "@/lib/server-safe";
import { getServerConnection } from "@/services/solana/server";
import { MAINNET_GENESIS_HASH, TARGET_NETWORK } from "@/lib/constants";

assertServerOnly();

export interface RpcNetworkCheck {
  connected: boolean;
  genesisHash: string | null;
  verified: boolean;
  error?: string;
}

export async function verifyRpcNetwork(): Promise<RpcNetworkCheck> {
  try {
    const connection = getServerConnection();
    const genesisHash = await connection.getGenesisHash();
    const verified = genesisHash === MAINNET_GENESIS_HASH;
    return { connected: true, genesisHash, verified };
  } catch (err) {
    return {
      connected: false,
      genesisHash: null,
      verified: false,
      error: err instanceof Error ? err.message : "RPC check failed",
    };
  }
}

export function networkLabelMatches(network: string | null | undefined): boolean {
  if (!network) return false;
  const normalized = network.trim().toLowerCase().replace(/-/g, "");
  const target = TARGET_NETWORK.toLowerCase().replace(/-/g, "");
  return normalized === target;
}