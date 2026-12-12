/**
 * Premium eligibility evaluation (pure logic).
 *
 * Either leg qualifies: total staked SOL (native delegated + liquid SOL
 * equivalent, gathered by the server service) at or above the threshold,
 * OR MULO holdings at or above their threshold. A failed holdings read
 * (`muloBalance: null`) never qualifies by itself — unknown is not entitled.
 */

export interface PremiumEligibility {
  entitled: boolean;
  stakeSol: number;
  muloBalance: number | null;
  qualifiedVia: "stake" | "hold" | "both" | null;
  minStakeSol: number;
  minMuloHold: number;
}

export function evaluatePremiumEligibility(input: {
  stakeSol: number;
  muloBalance: number | null;
  minStakeSol: number;
  minMuloHold: number;
}): PremiumEligibility {
  const stakeSol =
    Number.isFinite(input.stakeSol) && input.stakeSol > 0 ? input.stakeSol : 0;
  const muloBalance =
    input.muloBalance !== null && Number.isFinite(input.muloBalance)
      ? input.muloBalance
      : null;

  const stakeOk = stakeSol >= input.minStakeSol;
  const holdOk = muloBalance !== null && muloBalance >= input.minMuloHold;

  return {
    entitled: stakeOk || holdOk,
    stakeSol,
    muloBalance,
    qualifiedVia: stakeOk && holdOk ? "both" : stakeOk ? "stake" : holdOk ? "hold" : null,
    minStakeSol: input.minStakeSol,
    minMuloHold: input.minMuloHold,
  };
}
