import { assertServerOnly } from "@/lib/server-safe";
import { MULO_MINT } from "@/lib/constants";
import type { Candle } from "@/services/market/candles";

assertServerOnly();

const GMGN_HOST = "https://openapi.gmgn.ai";
const GMGN_API_KEY = process.env.GMGN_API_KEY || "";

const GMGN_RESOLUTION: Record<string, string> = {
  "1m": "1m",
  "5m": "5m",
  "15m": "15m",
  "1H": "1h",
  "4H": "4h",
  "1D": "1d",
};

const WINDOW_MS: Record<string, number> = {
  "1m": 12 * 3_600_000,
  "5m": 48 * 3_600_000,
  "15m": 7 * 24 * 3_600_000,
  "1H": 30 * 24 * 3_600_000,
  "4H": 60 * 24 * 3_600_000,
  "1D": 180 * 24 * 3_600_000,
};

let solUsdCache: { at: number; price: number | null } = { at: 0, price: null };

async function fetchSolUsd(): Promise<number | null> {
  if (solUsdCache.price !== null && Date.now() - solUsdCache.at < 60_000) {
    return solUsdCache.price;
  }
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 2500);
    const res = await fetch(
      "https://api.coingecko.com/api/v3/simple/price?ids=solana&vs_currencies=usd",
      { signal: controller.signal, cache: "no-store" }
    );
    clearTimeout(timer);
    if (!res.ok) return null;
    const json = (await res.json()) as { solana?: { usd?: number } };
    const price = json.solana?.usd ?? null;
    solUsdCache = { at: Date.now(), price };
    return price;
  } catch {
    return null;
  }
}

interface GmgnCandleRaw {
  time: number;
  open: string;
  high: string;
  low: string;
  close: string;
  volume: string;
  amount: string;
}

export function gmgnSupport(intervalId: string): boolean {
  return intervalId in GMGN_RESOLUTION && Boolean(GMGN_API_KEY);
}

export async function fetchGmgnCandles(
  intervalId: string
): Promise<Candle[] | null> {
  if (!gmgnSupport(intervalId)) return null;

  const resolution = GMGN_RESOLUTION[intervalId];
  const solUsd = await fetchSolUsd();
  if (solUsd === null) return null;

  const to = Date.now();
  const from = to - (WINDOW_MS[intervalId] ?? 3_600_000);
  const params = new URLSearchParams({
    chain: "sol",
    address: MULO_MINT,
    resolution,
    from: String(from),
    to: String(to),
    timestamp: String(Math.floor(Date.now() / 1000)),
    client_id: crypto.randomUUID(),
  });

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    const res = await fetch(`${GMGN_HOST}/v1/market/token_kline?${params}`, {
      headers: { "X-APIKEY": GMGN_API_KEY },
      signal: controller.signal,
      cache: "no-store",
    });
    clearTimeout(timer);
    if (!res.ok) return null;

    const json = (await res.json().catch(() => null)) as {
      code?: number;
      data?: { list?: GmgnCandleRaw[] };
    } | null;
    const list = json?.data?.list ?? [];
    if (!Array.isArray(list) || list.length === 0) return null;

    return list.map((c) => ({
      time: c.time,
      open: Number(c.open) / solUsd,
      high: Number(c.high) / solUsd,
      low: Number(c.low) / solUsd,
      close: Number(c.close) / solUsd,
      volume: Number(c.volume) / solUsd,
      buys: 0,
      sells: 0,
    }));
  } catch {
    return null;
  }
}