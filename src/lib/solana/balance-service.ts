import { PublicKey } from "@solana/web3.js";
import { getConnection } from "@/services/solana/connection";
import {
  getMuloBalance,
  getSolBalance,
  getTokenBalance,
} from "@/services/solana/balances";
import { MAINNET_GENESIS_HASH, SOL_USD_REFERENCE } from "@/lib/constants";
import { MULOCOIN } from "@/lib/mulocoin";

export interface TokenBalance {
  mint: string;
  symbol: string;
  balance: number;
}

export interface VerifiedPrices {
  solUsd: number | null;
  muloUsd: number | null;
}

export interface WalletSummary {
  address: string;
  solBalance: number | null;
  muloBalance: number | null;
  tokenBalances: TokenBalance[];
  portfolioValueUsd: number | null;
  network: "mainnet-beta" | "wrong-network" | "unknown";
  updatedAt: number;
}

export async function getSOLBalance(
  walletAddress: string
): Promise<number | null> {
  try {
    return await getSolBalance(new PublicKey(walletAddress));
  } catch (err) {
    console.error("getSOLBalance failed:", err);
    return null;
  }
}

export async function getMULOBalance(
  walletAddress: string
): Promise<number | null> {
  try {
    return await getMuloBalance(new PublicKey(walletAddress));
  } catch (err) {
    console.error("getMULOBalance failed:", err);
    return null;
  }
}

export async function getTokenBalances(
  walletAddress: string
): Promise<TokenBalance[]> {
  const publicKey = new PublicKey(walletAddress);
  const solBalance = await getSolBalance(publicKey);
  const muloBalance = await getMuloBalance(publicKey);
  return [
    { mint: "native", symbol: "SOL", balance: solBalance ?? 0 },
    { mint: MULOCOIN.mint, symbol: MULOCOIN.symbol, balance: muloBalance ?? 0 },
  ];
}

export async function getMuloTokenBalance(
  walletAddress: string,
  mint = MULOCOIN.mint
): Promise<number | null> {
  return getTokenBalance(new PublicKey(walletAddress), mint);
}

export async function fetchVerifiedPrices(): Promise<VerifiedPrices> {
  const solUsd =
    SOL_USD_REFERENCE && Number(SOL_USD_REFERENCE) > 0
      ? Number(SOL_USD_REFERENCE)
      : null;
  if (typeof window === "undefined") {
    return { solUsd, muloUsd: null };
  }
  try {
    const res = await fetch("/api/market", { cache: "no-store" });
    if (!res.ok) return { solUsd, muloUsd: null };
    const json = (await res.json()) as {
      status?: string;
      priceUsd?: number | null;
    };
    if (json.status === "ready" && typeof json.priceUsd === "number" && json.priceUsd > 0) {
      return { solUsd, muloUsd: json.priceUsd };
    }
    return { solUsd, muloUsd: null };
  } catch (err) {
    console.error("Fetching verified prices failed:", err);
    return { solUsd, muloUsd: null };
  }
}

export async function getPortfolioValue(
  walletAddress: string,
  prices?: VerifiedPrices
): Promise<number | null> {
  const [solBalance, muloBalance, currentPrices] = await Promise.all([
    getSOLBalance(walletAddress),
    getMULOBalance(walletAddress),
    prices ?? fetchVerifiedPrices(),
  ]);
  let total = 0;
  let hasValue = false;
  if (solBalance !== null && currentPrices.solUsd !== null) {
    total += solBalance * currentPrices.solUsd;
    hasValue = true;
  }
  if (muloBalance !== null && currentPrices.muloUsd !== null) {
    total += muloBalance * currentPrices.muloUsd;
    hasValue = true;
  }
  return hasValue ? total : null;
}

export async function verifyNetwork(): Promise<
  WalletSummary["network"]
> {
  try {
    const genesisHash = await getConnection().getGenesisHash();
    if (genesisHash === MAINNET_GENESIS_HASH) return "mainnet-beta";
    return "wrong-network";
  } catch (err) {
    console.error("Network verification failed:", err);
    return "unknown";
  }
}

export async function getWalletSummary(
  walletAddress: string,
  prices?: VerifiedPrices
): Promise<WalletSummary> {
  const [solBalance, muloBalance, portfolioValueUsd, network] =
    await Promise.all([
      getSOLBalance(walletAddress),
      getMULOBalance(walletAddress),
      getPortfolioValue(walletAddress, prices),
      verifyNetwork(),
    ]);
  return {
    address: walletAddress,
    solBalance,
    muloBalance,
    tokenBalances: [
      { mint: "native", symbol: "SOL", balance: solBalance ?? 0 },
      { mint: MULOCOIN.mint, symbol: MULOCOIN.symbol, balance: muloBalance ?? 0 },
    ],
    portfolioValueUsd,
    network,
    updatedAt: Date.now(),
  };
}