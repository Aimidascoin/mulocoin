export type DataStatus = "loading" | "ready" | "error" | "unavailable";

export interface ApiResponse<T> {
  success: boolean;
  error?: string;
  data?: T;
}

export interface TokenMetadata {
  status: DataStatus;
  name: string;
  symbol: string;
  mint: string;
  decimals: number;
  supply: number;
  description?: string;
  imageUrl?: string;
  jsonUri?: string;
  attributes?: Record<string, unknown>;
  mintAuthority?: string | null;
  freezeAuthority?: string | null;
  error?: string;
}

export interface MarketData {
  status: DataStatus;
  priceUsd: number | null;
  priceSol: number | null;
  source: "jupiter" | "pumpfun" | "none";
  updatedAt: number | null;
  marketCapUsd: number | null;
  circulatingSupply: number | null;
  change24hPct: number | null;
  volume24hUsd: number | null;
  liquidityUsd: number | null;
  error?: string;
}

export interface BondingCurveState {
  status: DataStatus;
  currentSol: number | null;
  targetSol: number;
  progressPct: number | null;
  source: "pumpfun" | "none";
  /** Virtual reserves (SOL / MULO ui decimals) for curve-aware quotes. */
  virtualSolReserves?: number | null;
  virtualTokenReserves?: number | null;
  error?: string;
}

export type TradeSide = "buy" | "sell" | "transfer" | "other";

export interface Trade {
  signature: string;
  side: TradeSide;
  amountSol: number | null;
  amountMulo: number | null;
  wallet: string;
  time: number | null;
  confirmed: boolean;
}

export interface Holder {
  rank: number;
  owner: string;
  balanceMulo: number;
  supplyPct: number;
}

export interface WhaleAlert {
  id: string;
  wallet: string;
  amountMulo: number;
  valueSol: number | null;
  side: TradeSide;
  time: number;
}

export interface CreatorVault {
  status: DataStatus;
  balanceSol: number | null;
  feeShare: number;
  authorized: boolean;
  source?: "pumpfun" | "none";
  error?: string;
}

export interface BuybackVault {
  status: DataStatus;
  balanceSol: number | null;
  thresholdSol: number;
  vaultStatus: "accumulating" | "threshold_reached" | "unavailable";
  source?: "pumpfun" | "none";
  error?: string;
}

export interface PortfolioSnapshot {
  totalValueUsd: number | null;
  solBalance: number | null;
  muloBalance: number | null;
  usdSupported: boolean;
  assets: Array<{
    symbol: string;
    balance: number;
    valueUsd: number | null;
  }>;
}

export interface PriceAlert {
  id: string;
  price: number;
  direction: "above" | "below";
  createdAt: number;
}

export interface WalletState {
  connected: boolean;
  publicKey: string | null;
  walletName: string | null;
  solBalance: number | null;
  /** SOL equivalent of mSOL + JitoSOL held by this wallet. */
  liquidStakedSol: number | null;
  /** Native + liquid-staked SOL; null while any component is unknown. */
  totalSol: number | null;
  marinadeStakedSol: number | null;
  jitoStakedSol: number | null;
  muloBalance: number | null;
  muvaBalance: number | null;
  solValueUsd: number | null;
  liquidStakedValueUsd: number | null;
  muloValueUsd: number | null;
  portfolioValueUsd: number | null;
  network: "mainnet-beta" | "wrong-network" | "unknown";
  capabilities: {
    signMessage: boolean;
    signTransaction: boolean;
  };
  balancesStatus: DataStatus;
  lastUpdated: number | null;
}

export interface TradingIntegrationConfig {
  configured: boolean;
  provider: "pumpfun";
  programId: string;
  partnerAddress: string;
  partnerFeeRatio: number;
  feesEnabled: boolean;
}

export type AntiRugFactorKey =
  | "mintAuthority"
  | "freezeAuthority"
  | "liquidity"
  | "creatorConcentration"
  | "contractVerification"
  | "tradingPermissions"
  | "upgradeAuthority"
  | "treasuryConcentration";

export type AntiRugFactorStatus = "pass" | "warning" | "fail" | "unknown";

export interface AntiRugFactor {
  key: AntiRugFactorKey;
  label: string;
  status: AntiRugFactorStatus;
  note: string;
}

export interface AntiRugScore {
  status: DataStatus;
  score: number | null;
  riskLabel: "LOW RISK" | "MODERATE RISK" | "HIGH RISK" | null;
  factors: AntiRugFactor[];
  error?: string;
}

export interface NetworkState {
  isMainnet: boolean;
  label: string;
}

export interface RugCheckRisk {
  name: string;
  level: "danger" | "warn" | "info" | "unknown";
  value?: number;
  description?: string;
}

export interface RugCheckSummary {
  fetched: boolean;
  score100: number | null;
  risks: RugCheckRisk[];
  lpLockedPct: number | null;
  url: string;
}

export interface TrustPack {
  status: DataStatus;
  mintAuthority: string | null;
  freezeAuthority: string | null;
  creator: {
    wallet: string;
    holdingPct: number | null;
    balanceMulo: number | null;
  } | null;
  nonPoolConcentrationPct: number | null;
  rugcheck: RugCheckSummary | null;
  lastVerifiedAt: number | null;
  error?: string;
}
