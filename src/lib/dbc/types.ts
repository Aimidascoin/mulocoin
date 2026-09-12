export const DBC_PROGRAM_ID =
  "dbcij3LWUppWqq96dh6gJWwBifmcGfLSB5D4DuSMaqN";

export const FEE_NUMERATOR_DENOMINATOR = 1_000_000_000;
export const MAX_TOTAL_FEE_NUMERATOR = 990_000_000;
export const MIN_BASE_FEE_BPS = 25; // 0.25%
export const MAX_BASE_FEE_BPS = 9900; // 99%

export const MIN_SQRT_PRICE = BigInt("4295048016");
export const MAX_SQRT_PRICE = BigInt("79226673521066979257578248091");

export const MIN_POOL_CREATION_FEE_SOL = 0.001;
export const MAX_POOL_CREATION_FEE_SOL = 100;

export const SPL_TOKEN = 0;
export const TOKEN_2022 = 1;

export const DAMM_V1 = 0;
export const DAMM_V2 = 1;

export const FEE_MODE_LINEAR = 0;
export const FEE_MODE_EXPONENTIAL = 1;
export const FEE_MODE_RATE_LIMITER = 2;

export const COLLECT_QUOTE = 0;
export const COLLECT_OUTPUT = 1;

export type FeeSchedule = {
  mode: number;
  startingFeeBps: number;
  endingFeeBps: number;
  numberOfPeriod: number;
  totalDurationMs: number;
  dynamicFeeEnabled: boolean;
};

export interface LiquidityDistribution {
  partnerPercentage: number;
  creatorPercentage: number;
  partnerPermanentLockedPercentage: number;
  creatorPermanentLockedPercentage: number;
}

export interface DbcTemplate {
  name: string;
  description: string;
  quoteMint: string;
  tokenType: number;
  decimals: number;
  migrationTarget: number;
  migrationQuoteThresholdSol: number;
  fee: FeeSchedule;
  collectFeeMode: number;
  creatorTradingFeePercentage: number;
  poolCreationFeeSol: number;
  migrationFeePercentage: number;
  creatorMigrationFeePercentage: number;
  liquidity: LiquidityDistribution;
  enableFirstSwapWithMinFee: boolean;
}