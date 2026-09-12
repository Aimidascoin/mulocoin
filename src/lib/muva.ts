export const MUVA = {
  name: "Mulo Vault",
  symbol: "MUVA",
  ticker: "MUVA",
  mint: "CiKSt986cFFVoBB43ycYpYL5AuuWAK1Gm19rin9U83VZ",
  pool: "8SWjBS3k9nqtHn5Gr3bEZj2TPaSN3FAvWquqwWA3CBcQ",
  config: "3PFgQKqmyDkm1vjzxRAuqbo3TGhXWr5MHBJ6U6jGhC6n",
  baseVault: "DPokaoHqddMQP2jvACgY5r8isAWzowiYgh4PcZnw72ya",
  quoteVault: "Arxw8zgGBLWeVDiK1RgpLHDVJgL9TPv8PVvNigBBVDvh",
  creator: "7GtSarEHjTJ6RC7L2bYfkNr5SXMBy98Kp7fr971apEPG",
  decimals: 6,
  quoteDecimals: 9,
  totalSupply: 1_000_000_000,
  feeShareTreasury: 0.45,
  feeShareProtocol: 0.05,
} as const;

export const MUVA_BASE_SUPPLY = MUVA.totalSupply * 10 ** MUVA.decimals;

export const MUVA_SOL_MINT =
  "So11111111111111111111111111111111111111112";