import { PublicKey } from "@solana/web3.js";
import { MULOCOIN, MULO_INTEGER_SUPPLY } from "@/lib/mulocoin";
import { getServerConnection } from "@/services/solana/server";
import { bondingCurvePda } from "@/lib/trading/pumpfun/constants";
import type { Holder } from "@/types";

export interface TopHoldersData {
  status: "ready";
  holders: Holder[];
  holderCount: number;
  externalHolders: number;
  totalNonZero: number;
}

/**
 * Top token accounts for $MULO from getTokenLargestAccounts, with owners
 * resolved per account. Throws on RPC failure so callers can decide
 * their own unavailable-state handling.
 */
export async function fetchTopHolders(): Promise<TopHoldersData> {
  const connection = getServerConnection();
  const mint = new PublicKey(MULOCOIN.mint);
  const curvePda = bondingCurvePda(mint).toBase58();
  const { value } = await connection.getTokenLargestAccounts(mint);

  const totalBaseSupply = Number(MULO_INTEGER_SUPPLY);

  const holders: Holder[] = [];
  const accountsWithOwner: { amountBase: number; owner: string }[] = [];

  for (let index = 0; index < value.length; index++) {
    const account = value[index];
    const balanceBase = Number(account.amount);
    let owner: string | null = null;
    try {
      const info = await connection.getParsedAccountInfo(account.address);
      const parsed = info.value
        ? (info.value.data as { parsed?: { info?: { owner?: string } } })
            .parsed?.info
        : null;
      owner = parsed?.owner ?? null;
    } catch {
      owner = null;
    }

    holders.push({
      rank: index + 1,
      owner: account.address.toBase58(),
      balanceMulo: Number(account.uiAmount ?? 0),
      supplyPct: totalBaseSupply > 0 ? (balanceBase / totalBaseSupply) * 100 : 0,
    });

    if (owner) {
      accountsWithOwner.push({ amountBase: balanceBase, owner });
    }
  }

  const protocolVaultOwners = new Set<string>();
  for (const a of accountsWithOwner) {
    if (a.owner !== curvePda && a.amountBase > totalBaseSupply * 0.5) {
      protocolVaultOwners.add(a.owner);
    }
  }
  const external = accountsWithOwner.filter(
    (a) => a.owner !== curvePda && !protocolVaultOwners.has(a.owner)
  );

  return {
    status: "ready",
    holders,
    holderCount: holders.length,
    externalHolders: external.length,
    totalNonZero: holders.reduce(
      (sum, h) => sum + (h.balanceMulo > 0 ? 1 : 0),
      0
    ),
  };
}
