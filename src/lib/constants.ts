import { MULOCOIN, MULO_BONDING_CURVE } from "@/lib/mulocoin";
import { DBC_PROGRAM_ID } from "@/lib/dbc/types";

export { DBC_PROGRAM_ID, MULO_BONDING_CURVE };

export const NETWORK = "mainnet-beta";
export const NETWORK_DISPLAY = "Solana Mainnet Beta";
export const TARGET_NETWORK = "mainnet" as const;
export const MAINNET_GENESIS_HASH =
  "5eykt4UsFv8P8NJdTREpY1vzqKqZKvdpKuc147dw2N9d";
export const EXPLORER_BASE_URL = "https://explorer.solana.com";

export const DEMO_MODE = process.env.NEXT_PUBLIC_DEMO_MODE === "true";

export const RPC_URL =
  process.env.NEXT_PUBLIC_SOLANA_RPC_URL ||
  "https://api.mainnet-beta.solana.com";

export const WS_URL = process.env.NEXT_PUBLIC_SOLANA_WS_URL || RPC_URL;

export const MULO_MINT = process.env.NEXT_PUBLIC_MULO_MINT || MULOCOIN.mint;

export const CREATOR_WALLET =
  process.env.NEXT_PUBLIC_CREATOR_WALLET_ADDRESS || MULOCOIN.creatorWallet;

export const SOCIAL_LINKS = {
  twitter: process.env.NEXT_PUBLIC_TWITTER_URL || "https://x.com/MuloCoin",
  telegram: process.env.NEXT_PUBLIC_TELEGRAM_URL || "https://t.me/MuloCoin",
  discord: process.env.NEXT_PUBLIC_DISCORD_URL || "https://discord.gg/gcMQwPkwR==",
  whatsapp:
    process.env.NEXT_PUBLIC_WHATSAPP_URL || "https://wa.me/27712836773",
};

export const INFRASTRUCTURE_ATTRIBUTION = (
  process.env.NEXT_PUBLIC_INFRASTRUCTURE_ATTRIBUTION || ""
).trim();

export const WHALE_THRESHOLD_MULO = 250_000;

export const SLIPPAGE_OPTIONS = [0.001, 0.005, 0.01, 0.02, 0.05];
export const HIGH_SLIPPAGE_WARNING = 0.05;

export const SOL_USD_REFERENCE =
  process.env.NEXT_PUBLIC_SOL_USD_REFERENCE || "";