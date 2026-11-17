// Net APY used across the staking UI. This is a current provider rate, shown
// as context only — growth figures come from measured daily snapshots in
// ./staking/growth-history.ts, never from multiplying a balance by this rate.

import { compareLiquidProviders, type ProviderComparison } from "./recommendation";

/** Net APY used by the recommendation engine for a provider (after reward fee). */
export function netApyPctForProvider(id: "marinade" | "jito"): number {
  const match: ProviderComparison | undefined = compareLiquidProviders().find((p) => p.id === id);
  return match?.netApyPct ?? 0;
}
