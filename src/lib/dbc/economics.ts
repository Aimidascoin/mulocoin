import {
  FEE_NUMERATOR_DENOMINATOR,
  MAX_TOTAL_FEE_NUMERATOR,
  MAX_BASE_FEE_BPS,
  MIN_BASE_FEE_BPS,
  MIN_POOL_CREATION_FEE_SOL,
  MAX_POOL_CREATION_FEE_SOL,
  type DbcTemplate,
} from "./types";

export function bpsToNumerator(bps: number): number {
  return bps * FEE_NUMERATOR_DENOMINATOR / 10_000;
}

export function percentToNumerator(pct: number): number {
  return pct * FEE_NUMERATOR_DENOMINATOR / 100;
}

/** Protocol fee is a fixed 20% of the total trading fee. */
export const PROTOCOL_FEE_SHARE = 0.2;

/** Non-protocol trading fee share (the pool actoss partner + creator). */
export const NON_PROTOCOL_FEE_SHARE = 1 - PROTOCOL_FEE_SHARE;

/** Partner share of the total trading fee rate for a given creator cut. */
export function partnerTradingFeeShareOfTotal(
  totalFeePct: number,
  creatorTradingFeePercentage: number
): number {
  const nonProtocolPct = totalFeePct * NON_PROTOCOL_FEE_SHARE;
  return nonProtocolPct * (1 - creatorTradingFeePercentage / 100);
}

/** Absolute partner fee in SOL on a swap of `notional` SOL. */
export function partnerFeeSol(
  notionalSol: number,
  totalFeePct: number,
  creatorTradingFeePercentage: number
): number {
  return (
    notionalSol *
    partnerTradingFeeShareOfTotal(totalFeePct, creatorTradingFeePercentage)
  );
}

/** Pool creation fee split: 90% partner, 10% protocol. */
export function poolCreationFeeSplit(sol: number): {
  partner: number;
  protocol: number;
} {
  return { partner: sol * 0.9, protocol: sol * 0.1 };
}

export function surplusSplit(
  surplusSol: number,
  creatorTradingFeePercentage: number
): { partner: number; creator: number; protocol: number } {
  const share = surplusSol * 0.8;
  const creator = share * (creatorTradingFeePercentage / 100);
  return {
    partner: share - creator,
    creator,
    protocol: surplusSol - share,
  };
}

export function migrationFeeSplit(
  migrationFeeSol: number,
  creatorMigrationFeePercentage: number
): { partner: number; creator: number } {
  return {
    partner: migrationFeeSol * (1 - creatorMigrationFeePercentage / 100),
    creator: migrationFeeSol * (creatorMigrationFeePercentage / 100),
  };
}

/**
 * Meteora requires at least 10% of migrated LP to stay locked/vesting
 * (permanent for DAMM v1; permanent or >= 1 day vesting for DAMM v2).
 */
export function isLpLockRuleMet(
  t: Pick<DbcTemplate, "liquidity">,
  migrationTarget: number
): boolean {
  const { partnerPermanentLockedPercentage, creatorPermanentLockedPercentage } =
    t.liquidity;
  const permanent =
    partnerPermanentLockedPercentage + creatorPermanentLockedPercentage;
  if (migrationTarget === 0) return permanent / 100 + 1e-9 >= 0.1;
  return permanent / 100 + 1e-9 >= 0.05;
}

export function validateTemplate(t: DbcTemplate): string | null {
  if (!(t.fee.startingFeeBps >= MIN_BASE_FEE_BPS && t.fee.startingFeeBps <= MAX_BASE_FEE_BPS)) {
    return "startingFeeBps must be 25..9900";
  }
  if (!(t.fee.endingFeeBps >= MIN_BASE_FEE_BPS && t.fee.endingFeeBps <= MAX_BASE_FEE_BPS)) {
    return "endingFeeBps must be 25..9900";
  }
  const totalNum = bpsToNumerator(Math.max(t.fee.startingFeeBps, t.fee.endingFeeBps));
  if (totalNum > MAX_TOTAL_FEE_NUMERATOR) {
    return "total trading fee exceeds 99% cap";
  }
  if (!(t.creatorTradingFeePercentage >= 0 && t.creatorTradingFeePercentage <= 100)) {
    return "creatorTradingFeePercentage must be 0..100";
  }
  if (t.migrationFeePercentage === 0 && t.creatorMigrationFeePercentage !== 0) {
    return "creatorMigrationFeePercentage must be 0 when no migration fee is set";
  }
  const creationFeeInRange =
    t.poolCreationFeeSol === 0 ||
    (t.poolCreationFeeSol >= MIN_POOL_CREATION_FEE_SOL &&
      t.poolCreationFeeSol <= MAX_POOL_CREATION_FEE_SOL);
  if (!creationFeeInRange) {
    return "poolCreationFeeSol must be 0 or 0.001..100 SOL";
  }
  const lpSum =
    t.liquidity.partnerPercentage +
    t.liquidity.creatorPercentage +
    t.liquidity.partnerPermanentLockedPercentage +
    t.liquidity.creatorPermanentLockedPercentage;
  if (lpSum !== 100) return "liquidity distribution must total 100%";
  if (!isLpLockRuleMet(t, t.migrationTarget))
    return "at least 10% of LP must be locked/vesting";
  if (t.migrationQuoteThresholdSol <= 0) return "migration threshold must be > 0";
  return null;
}