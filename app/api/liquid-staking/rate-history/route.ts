import { NextResponse } from "next/server";
import { GROWTH_HORIZONS, type GrowthHorizonId } from "@/lib/staking/growth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Real historical SOL-denominated rates for liquid staking tokens, plus the
 * percentage change over each horizon. CoinGecko's `vs_currency=sol` series is
 * the token's SOL price; every percentage uses that ONE series at both ends so
 * a market premium can never flip a bar's sign. No projection, no APY math.
 */

const COIN_IDS: Record<"marinade" | "jito", string> = {
  marinade: "msol",
  jito: "jito-staked-sol",
};

const DAY_MS = 86_400_000;
const CACHE_TTL_MS = 30 * 60 * 1000;

export interface RateBaseline {
  rate: number;
  at: number;
  /** Real percentage change from this baseline to the current rate. */
  pct: number;
}
export type RateBaselines = Partial<Record<GrowthHorizonId, RateBaseline>>;
export interface RateHistoryData {
  provider: "marinade" | "jito";
  baselines: RateBaselines;
  currentRate: number;
  updatedAt: number;
}

interface CacheEntry {
  at: number;
  data: RateHistoryData;
}
const cache = new Map<"marinade" | "jito", CacheEntry>();

type Point = [number, number];

function validPoints(raw: unknown): Point[] {
  if (!Array.isArray(raw)) return [];
  return raw.filter(
    (point): point is Point =>
      Array.isArray(point) &&
      Number.isFinite(point[0]) &&
      point[0] > 0 &&
      Number.isFinite(point[1]) &&
      point[1] > 0
  );
}

async function fetchSeries(coinId: string, days: number): Promise<Point[]> {
  const response = await fetch(
    `https://api.coingecko.com/api/v3/coins/${coinId}/market_chart?vs_currency=sol&days=${days}`,
    { headers: { accept: "application/json" }, next: { revalidate: 1800 } }
  );
  if (!response.ok) throw new Error(`Rate history unavailable (${response.status}).`);
  const json = (await response.json()) as { prices?: unknown };
  return validPoints(json.prices);
}

function closestPoint(points: Point[], target: number): Point {
  return points.reduce((best, point) =>
    Math.abs(point[0] - target) < Math.abs(best[0] - target) ? point : best
  );
}

function buildData(provider: "marinade" | "jito", long: Point[], short: Point[]): RateHistoryData {
  // Hourly series gives a precise 1-day baseline and a current rate; the yearly
  // series covers the longer windows. Both use the same CoinGecko SOL series.
  const currentRate = short[short.length - 1][1];
  const now = short[short.length - 1][0];
  const baselines: RateBaselines = {};

  for (const horizon of GROWTH_HORIZONS) {
    const series = horizon.id === "day" ? short : long;
    const point = closestPoint(series, now - horizon.days * DAY_MS);
    baselines[horizon.id] = {
      rate: point[1],
      at: point[0],
      pct: Number((((currentRate - point[1]) / point[1]) * 100).toFixed(6)),
    };
  }

  return { provider, baselines, currentRate, updatedAt: Date.now() };
}

export async function GET(request: Request) {
  const provider = new URL(request.url).searchParams.get("provider");
  if (provider !== "marinade" && provider !== "jito") {
    return NextResponse.json(
      { success: false, error: "provider must be marinade or jito.", data: null },
      { status: 400 }
    );
  }

  const cached = cache.get(provider);
  if (cached && Date.now() - cached.at < CACHE_TTL_MS) {
    return NextResponse.json({ success: true, error: null, data: cached.data });
  }

  try {
    const [long, short] = await Promise.all([
      fetchSeries(COIN_IDS[provider], 365),
      fetchSeries(COIN_IDS[provider], 2),
    ]);
    if (!long.length || !short.length) throw new Error("Rate history returned no usable points.");
    const data = buildData(provider, long, short);
    cache.set(provider, { at: Date.now(), data });
    return NextResponse.json({ success: true, error: null, data });
  } catch (err) {
    // Serve a stale cache rather than blanking the bars on a transient failure.
    if (cached) return NextResponse.json({ success: true, error: null, data: cached.data });
    return NextResponse.json(
      {
        success: false,
        error: err instanceof Error ? err.message : "Rate history unavailable.",
        data: null,
      },
      { status: 503 }
    );
  }
}
