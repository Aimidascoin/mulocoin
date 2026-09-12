import { MULOCOIN } from "@/lib/mulocoin";

export function marketCapUsd(priceUsd: number): number {
  return priceUsd * MULOCOIN.totalSupply;
}

export function bondingCurveProgress(raisedSol: number): number {
  if (!Number.isFinite(raisedSol) || raisedSol <= 0) return 0;
  const pct = (raisedSol / MULOCOIN.graduationTargetSol) * 100;
  return Math.min(100, Math.max(0, pct));
}

export function solRemainingToGraduation(raisedSol: number): number {
  return Math.max(0, MULOCOIN.graduationTargetSol - raisedSol);
}

export function creatorFeeSol(proceedsSol: number): number {
  return proceedsSol * MULOCOIN.creatorFeeShare;
}

export function buybackEligible(balanceSol: number): boolean {
  return Number.isFinite(balanceSol) && balanceSol >= MULOCOIN.buybackThresholdSol;
}

export function estimateMuloReceived(solSpent: number, priceSolPerMulo: number): number {
  if (!Number.isFinite(solSpent) || !Number.isFinite(priceSolPerMulo) || priceSolPerMulo <= 0) {
    return -1;
  }
  return solSpent / priceSolPerMulo;
}