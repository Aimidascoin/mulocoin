import { assertServerOnly } from "@/lib/server-safe";

assertServerOnly();

export const QUOTE_TTL_MS = 15_000;

export const TRADING_ENABLED_REQUIRED_CHECKS: string[] = [
  "Solana RPC connected",
  "RPC network verified as mainnet",
  "Trading provider reachable",
  "Provider network matches mainnet",
  "Program ID verified",
  "MULO market exists",
  "MULO market is active",
];