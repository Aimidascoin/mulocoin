export type GmgnWalletClass =
  | "smart"
  | "kol"
  | "whale"
  | "sniper"
  | "rat"
  | "bundler"
  | "fresh"
  | "creator"
  | "top"
  | "other";

export interface GmgnTrader {
  address: string;
  name: string | null;
  twitter: string | null;
  tags: string[];
  topClass: GmgnWalletClass;
  buyVolumeUsd: number;
  sellVolumeUsd: number;
  balanceUsd: number;
  balancePct: number;
  buyTxCount: number;
  sellTxCount: number;
  realizedProfit: number | null;
  unrealizedProfit: number | null;
  isOnCurve: boolean;
  isNew: boolean;
  isSuspicious: boolean;
  lastActive: number | null;
}

export interface GmgnIntel {
  available: boolean;
  symbol: string;
  name: string | null;
  logo: string | null;
  holderCount: number | null;
  launchpadProgress: number | null;
  priceUsd: number | null;
  walletTags: {
    smart: number;
    renowned: number;
    whale: number;
    sniper: number;
    rat: number;
    bundler: number;
    fresh: number;
    creator: number;
    top: number;
  };
  traders: GmgnTrader[];
}

export const WALLET_CLASS_LABEL: Record<GmgnWalletClass, string> = {
  smart: "Smart",
  kol: "KOL",
  whale: "Whale",
  sniper: "Sniper",
  rat: "Rat",
  bundler: "Bundler",
  fresh: "Fresh",
  creator: "Creator",
  top: "Top",
  other: "Trader",
};