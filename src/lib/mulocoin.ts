export const MULOCOIN = {
  name: "MuloCoin",
  symbol: "$MULO",
  ticker: "MULO",
  mint: "CrW8SUAiL7hvCTkKL4esWyTE5XiqANZZo5sW3GXQpump",
  decimals: 6,
  totalSupply: 1_000_000_000,
  graduationTargetSol: 85,
  creatorFeeShare: 0.4,
  treasuryFeeShare: 0.4,
  buybackFeeShare: 0.2,
  // pump.fun program trading fee (1.25% per pump.fun/docs/fees: 0.30%
  // creator + 0.95% protocol). The MuloCoin partner fee (env-driven,
  // currently 0.5%) is charged on top — see /api/trading/config.
  tradingFeePct: 0.0125,
  buybackThresholdSol: 0.1,
  defaultSlippage: 0.02,
  creatorWallet: "7GtSarEHjTJ6RC7L2bYfkNr5SXMBy98Kp7fr971apEPG",
} as const;

export const MULO_BONDING_CURVE =
  "BPbS4oFJEBP4kT3JrZWbQyJu3EgfQ7TpcRFsm4PsruuW";

export const MULO_INTEGER_SUPPLY =
  MULOCOIN.totalSupply * 10 ** MULOCOIN.decimals;

export type SlippageOption = number;