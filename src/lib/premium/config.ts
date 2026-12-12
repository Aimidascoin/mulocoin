/**
 * SOLMINER Pro (premium AI) configuration — server-only.
 *
 * Access model (owner decision, 2026-12-12): stake-or-hold. A wallet
 * qualifies when EITHER it stakes at least `minStakeSol` SOL through
 * MULOCOIN positions (native + liquid) OR holds at least `minMuloHold`
 * MULO. Both thresholds are env-tunable without redeploying logic.
 *
 * Environment (all optional):
 *   PREMIUM_MIN_STAKE_SOL   default 1
 *   PREMIUM_MIN_MULO_HOLD   default 100000
 *   PREMIUM_AUTH_SECRET     HMAC secret (falls back to REWARDS_CHALLENGE_SECRET)
 */

import { assertServerOnly } from "@/lib/server-safe";

assertServerOnly();

export interface PremiumConfig {
  minStakeSol: number;
  minMuloHold: number;
  /** Entitlement token lifetime after a successful signature+eligibility check. */
  tokenTtlMs: number;
}

export const PREMIUM_TOKEN_TTL_MS = 24 * 60 * 60 * 1000;

/** Rows exposed to non-premium callers of the rankings endpoint (teaser). */
export const FREE_ROWS_LIMIT = 10;
/** History window exposed to non-premium callers. */
export const FREE_HISTORY_DAYS = 7;

function positiveNumber(raw: string | undefined, fallback: number): number {
  const n = Number(raw);
  return Number.isFinite(n) && n > 0 ? n : fallback;
}

export function getPremiumConfig(): PremiumConfig {
  return {
    minStakeSol: positiveNumber(process.env.PREMIUM_MIN_STAKE_SOL?.trim(), 1),
    minMuloHold: positiveNumber(
      process.env.PREMIUM_MIN_MULO_HOLD?.trim(),
      100_000
    ),
    tokenTtlMs: PREMIUM_TOKEN_TTL_MS,
  };
}
