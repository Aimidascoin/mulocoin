import { MarinadeAdapter } from "./providers/marinade/adapter";
import { JitoAdapter } from "./providers/jito/adapter";
import type { LiquidStakingProviderId } from "@/lib/liquid-staking/types";

const adapters = {
  marinade: new MarinadeAdapter(),
  jito: new JitoAdapter(),
} as const;

export function getLiquidStakingAdapter(id: LiquidStakingProviderId = "marinade") {
  const adapter = adapters[id as keyof typeof adapters];
  if (!adapter) throw new Error(`Unknown liquid staking provider: ${id}`);
  return adapter;
}

export function listLiquidStakingProviders(): LiquidStakingProviderId[] {
  return Object.keys(adapters) as LiquidStakingProviderId[];
}

export const LIQUID_STAKING_ENABLED =
  (process.env.NEXT_PUBLIC_LIQUID_STAKING_ENABLED ?? "true").toLowerCase() === "true";
