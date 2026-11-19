import { GROWTH_HORIZONS, type GrowthPoint } from "@/lib/staking/growth";

/** One real historical SOL rate and its measured change, from the rate-history API. */
export interface RateBaseline {
  rate: number;
  at: number;
  pct: number;
}
export type RateBaselines = Partial<Record<"day" | "week" | "month" | "year", RateBaseline>>;

interface RateGrowthInput {
  baselines: RateBaselines | null | undefined;
  /** Live SOL value of the position, used only for the optional SOL label. */
  balanceSol: number;
}

/**
 * Turn real historical rate changes into growth points. The percentage comes
 * straight from the API, where it is measured within one consistent SOL price
 * series — no projection and no dependence on personal snapshots.
 */
export function rateGrowthPoints({ baselines, balanceSol }: RateGrowthInput): GrowthPoint[] {
  return GROWTH_HORIZONS.map((horizon) => {
    const base = baselines?.[horizon.id];
    const valid =
      base && Number.isFinite(base.pct) && Number.isFinite(base.rate) && base.rate > 0;

    if (!valid || !base) {
      return {
        ...horizon,
        pct: 0,
        sol: 0,
        status: "pending",
        needDays: horizon.days,
      } satisfies GrowthPoint;
    }

    const startingSol = balanceSol / (1 + base.pct / 100);
    return {
      ...horizon,
      pct: base.pct,
      sol: Number((balanceSol - startingSol).toFixed(12)),
      status: "real",
      needDays: 0,
      baseSol: Number(startingSol.toFixed(12)),
      baseAt: base.at,
    } satisfies GrowthPoint;
  });
}
