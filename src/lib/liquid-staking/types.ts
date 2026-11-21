// Shared types for the liquid staking pathway.
// Keep these independent of any single provider so a second provider
// (e.g. JitoSOL) can be added without changing consumers.

export type LiquidStakingProviderId = "marinade" | "jito";

export interface LiquidStakingProviderInfo {
  id: LiquidStakingProviderId;
  name: string;
  tokenSymbol: string;
  tokenMint: string; // verified on-chain mint
  programId: string; // verified program id
  network: "mainnet-beta" | "devnet";
  status: "operational" | "degraded" | "disabled";
  rewardFeePct: number; // 0 for Marinade
  withdrawalFeePct: number; // delayed unstake fee
  instantUnstakeFeeRangePct: [number, number];
  decimals: number;
  website: string;
  docs: string;
}

export interface LiquidStakingQuote {
  provider: LiquidStakingProviderId;
  inputSol: number; // SOL entered by user
  inputLamports: number;
  exchangeRate: number; // mSOL per SOL (SOL per mSOL inverted handled by caller)
  mSolPerSol: number; // how many mSOL per 1 SOL
  solPerMSol: number; // how many SOL per 1 mSOL (appreciates over time)
  estimatedTokenOutput: number; // mSOL tokens received
  estimatedTokenOutputLamports: number;
  txFeeSol: number; // estimated network fee
  ataRentSol: number; // ATA rent if new account needed
  totalCostSol: number; // txFee + ataRent
  netInvestedSol: number; // inputSol - totalCostSol
  minViableSol: number; // smallest amount that makes sense after costs
  lastUpdated: number; // epoch ms
  dataSource: string;
}

/**
 * One verified, on-chain liquid-staking deposit reconstructed from the wallet's
 * own signed transaction history. Shared between the server reader and clients.
 */
export interface LiquidDeposit {
  provider: LiquidStakingProviderId;
  signature: string;
  slot: number;
  /** Epoch milliseconds from the block the transaction landed in. */
  blockTimeMs: number;
  /** SOL actually debited for the stake (network fee + ATA rent removed). */
  depositedSol: number;
  /** Provider tokens received by the wallet (mSOL / JitoSOL). */
  tokensReceived: number;
  mint: string;
}

export interface LiquidStakingPosition {
  wallet: string;
  provider: LiquidStakingProviderId;
  tokenMint: string;
  tokenBalance: number; // mSOL
  tokenBalanceLamports: number;
  solPerToken: number; // current exchange rate (SOL per mSOL)
  solEquivalent: number; // tokenBalance * solPerToken
  usdEquivalent: number | null;
  initialDepositSol: number | null; // not tracked on-chain; client-supplied at deposit time (stored locally)
  stakingGainSol: number | null; // solEquivalent - initialDepositSol
  lastUpdated: number;
}

export interface LiquidDepositPrepareResult {
  provider: LiquidStakingProviderId;
  transaction: string; // base64 serialized (unsigned or partially signed)
  signers: string[]; // base58 pubkeys of additional signers (none for marinade deposit)
  estimatedTokenOutput: number;
  exchangeRate: number;
  lastUpdated: number;
  /** Disclosed platform fee included in this transaction, in SOL (0 when off). */
  platformFeeSol: number;
  /** Share of the fee sent to the MULO buyback wallet, in SOL. */
  buybackSol: number;
  /** Fee rate actually applied to this deposit, in basis points. */
  feeBps: number;
  /** True when a provider referral code was applied (when configured). */
  referralApplied: boolean;
  /** Verified user-referrer wallet credited in this transaction, if any. */
  referrerAddress: string | null;
  /** SOL paid directly to the referrer from the disclosed fee. */
  referrerSol: number;
  /** Referrer's share of the fee, expressed in basis points of the deposit. */
  referralFeeBps: number;
}

export interface LiquidExitQuote {
  provider: LiquidStakingProviderId;
  method: "instant" | "delayed";
  inputTokenAmount: number; // mSOL
  estimatedSolOutput: number;
  feePct: number;
  feeSol: number;
  slippagePct: number;
  estimatedWaitEpochs: number; // 0 for instant
  lastUpdated: number;
}

export interface LiquidExitPrepareResult {
  provider: LiquidStakingProviderId;
  method: "instant" | "delayed";
  transaction: string; // base64
  signers: string[]; // base58 of extra signers (ticket keypair for delayed)
  estimatedSolOutput: number;
  lastUpdated: number;
}
export interface ProviderAdapter {
  getInfo(network: "mainnet-beta" | "devnet"): Promise<LiquidStakingProviderInfo>;
  getExchangeRate(network: "mainnet-beta" | "devnet"): Promise<{ mSolPerSol: number; solPerMSol: number; lastUpdated: number }>;
  getMinimumDepositSol(network: "mainnet-beta" | "devnet"): Promise<number>;
  prepareDeposit(params: {
    network: "mainnet-beta" | "devnet";
    wallet: string;
    amountLamports: number;
    /** Already validated, canonical referrer wallet (or null for no referral). */
    referrer?: string | null;
  }): Promise<LiquidDepositPrepareResult>;
  verifyDeposit(params: { network: "mainnet-beta" | "devnet"; signature: string; wallet: string }): Promise<{ verified: boolean; tokenBalance: number; exchangeRate: number }>;
  getPosition(params: { network: "mainnet-beta" | "devnet"; wallet: string }): Promise<LiquidStakingPosition>;
  getExitQuote(params: { network: "mainnet-beta" | "devnet"; wallet: string; tokenAmount: number; method: "instant" | "delayed" }): Promise<LiquidExitQuote>;
  prepareExit(params: {
    network: "mainnet-beta" | "devnet";
    wallet: string;
    tokenAmount: number;
    method: "instant" | "delayed";
  }): Promise<LiquidExitPrepareResult>;
}
