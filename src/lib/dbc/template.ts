import {
  SPL_TOKEN,
  DAMM_V2,
  FEE_MODE_LINEAR,
  COLLECT_QUOTE,
  type DbcTemplate,
} from "./types";

export const SOL_MINT = "So11111111111111111111111111111111111111112";

/**
 * Default partner template for MuloCoin-style launches.
 * Anti-sniper schedule + partner-heavy income split + Meteora-migrator
 * 10 SOL migration threshold (DAMM v2, SPL token).
 *
 * Note: DAMM v1 is deprecated for new configs (the SDK rejects
 * `MigrationOption.MET_DAMM`), so new pools graduate to DAMM v2.
 */
export function buildMuloDbcTemplate(): DbcTemplate {
  return {
    name: "MuloCoin Standard",
    description:
      "Anti-sniper launch: 2% linear-decaying fee, 10 SOL migration to DAMM v2.",
    quoteMint: SOL_MINT,
    tokenType: SPL_TOKEN,
    decimals: 6,
    migrationTarget: DAMM_V2,
    migrationQuoteThresholdSol: 10,
    fee: {
      mode: FEE_MODE_LINEAR,
      startingFeeBps: 200, // 2%
      endingFeeBps: 25, // 0.25%
      numberOfPeriod: 30, // decays over 30 periods
      totalDurationMs: 10 * 60_000, // ~10 minutes
      dynamicFeeEnabled: true,
    },
    collectFeeMode: COLLECT_QUOTE,
    creatorTradingFeePercentage: 5,
    poolCreationFeeSol: 0.5,
    migrationFeePercentage: 1, // 1% of threshold at graduation
    creatorMigrationFeePercentage: 50,
    liquidity: {
      partnerPercentage: 90, // claimable LP stays with launchpad revenue
      creatorPercentage: 0,
      partnerPermanentLockedPercentage: 5,
      creatorPermanentLockedPercentage: 5, // 10% permanent lock (DAMM v1 rule)
    },
    enableFirstSwapWithMinFee: true,
  };
}