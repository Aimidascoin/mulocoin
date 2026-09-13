import { assertServerOnly } from "@/lib/server-safe";
import { MULO_MINT, MULO_BONDING_CURVE } from "@/lib/constants";
import type {
  GmgnTrader,
  GmgnIntel,
  GmgnWalletClass,
} from "@/services/gmgn/intel-types";

assertServerOnly();

const GMGN_HOST = "https://openapi.gmgn.ai";
const GMGN_API_KEY = process.env.GMGN_API_KEY || "";

let intelCache: { at: number; value: GmgnIntel | null } = {
  at: 0,
  value: null,
};

export type { GmgnTrader, GmgnIntel, GmgnWalletClass };
export { WALLET_CLASS_LABEL } from "@/services/gmgn/intel-types";

export function gmgnKeyConfigured(): boolean {
  return Boolean(GMGN_API_KEY);
}

const TAG_CLASS: Record<string, GmgnWalletClass> = {
  smart_degen: "smart",
  renowned: "kol",
  whale: "whale",
  bluechip_owner: "smart",
  dex_bot: "smart",
  sniper: "sniper",
  rat_trader: "rat",
  bundler: "bundler",
  fresh_wallet: "fresh",
  creator: "creator",
  dev: "creator",
  dev_team: "creator",
  top_holder: "top",
  transfer_in: "other",
};

export function classifyWallets(tags: string[]): GmgnWalletClass {
  for (const tag of tags) {
    const cls = TAG_CLASS[tag];
    if (cls) return cls;
  }
  return "other";
}

function toNum(value: unknown): number {
  const n = typeof value === "number" ? value : Number(value);
  return Number.isFinite(n) ? n : 0;
}

function toNumOrNull(value: unknown): number | null {
  if (value === null || value === undefined || value === "") return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

interface GmgnTraderRaw {
  address?: string;
  wallet_tag_v2?: string;
  buy_volume_cur?: unknown;
  sell_volume_cur?: unknown;
  usd_value?: unknown;
  amount_percentage?: unknown;
  buy_tx_count_cur?: unknown;
  sell_tx_count_cur?: unknown;
  realized_profit?: unknown;
  unrealized_profit?: unknown;
  is_on_curve?: unknown;
  is_new?: unknown;
  is_suspicious?: unknown;
  last_active_timestamp?: unknown;
  maker_token_tags?: unknown[];
  name?: unknown;
  twitter_username?: unknown;
}

function normalizeTrader(raw: GmgnTraderRaw): GmgnTrader {
  const tags = (raw.maker_token_tags ?? [])
    .filter((t): t is string => typeof t === "string")
    .map((t) => t.toLowerCase());
  if (raw.wallet_tag_v2 && raw.wallet_tag_v2.includes("top")) {
    if (!tags.includes("top_holder")) tags.unshift("top_holder");
  }
  return {
    address: raw.address ?? "",
    name: typeof raw.name === "string" && raw.name !== "" ? raw.name : null,
    twitter:
      typeof raw.twitter_username === "string" && raw.twitter_username !== ""
        ? raw.twitter_username
        : null,
    tags,
    topClass: classifyWallets(tags),
    buyVolumeUsd: toNum(raw.buy_volume_cur),
    sellVolumeUsd: toNum(raw.sell_volume_cur),
    balanceUsd: toNum(raw.usd_value),
    balancePct: toNum(raw.amount_percentage),
    buyTxCount: toNum(raw.buy_tx_count_cur),
    sellTxCount: toNum(raw.sell_tx_count_cur),
    realizedProfit: toNumOrNull(raw.realized_profit),
    unrealizedProfit: toNumOrNull(raw.unrealized_profit),
    isOnCurve: Boolean(raw.is_on_curve),
    isNew: Boolean(raw.is_new),
    isSuspicious: Boolean(raw.is_suspicious),
    lastActive: toNumOrNull(raw.last_active_timestamp),
  };
}

async function gmgnGet<T>(
  path: string,
  params: Record<string, string>
): Promise<T | null> {
  if (!GMGN_API_KEY) return null;
  const query = new URLSearchParams({
    ...params,
    timestamp: String(Math.floor(Date.now() / 1000)),
    client_id: crypto.randomUUID(),
  });
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    const res = await fetch(`${GMGN_HOST}${path}?${query}`, {
      headers: { "X-APIKEY": GMGN_API_KEY },
      signal: controller.signal,
      cache: "no-store",
    });
    clearTimeout(timer);
    if (!res.ok) return null;
    const json = (await res.json().catch(() => null)) as {
      code?: number;
      data?: T;
    } | null;
    if (json?.code !== 0 || json.data == null) return null;
    return json.data;
  } catch {
    return null;
  }
}

export async function fetchGmgnIntel(): Promise<GmgnIntel | null> {
  if (!gmgnKeyConfigured()) return null;

  if (intelCache.value && Date.now() - intelCache.at < 30_000) {
    return intelCache.value;
  }

  const [info, traders] = await Promise.all([
    gmgnGet<Record<string, unknown>>("/v1/token/info", {
      chain: "sol",
      address: MULO_MINT,
    }),
    gmgnGet<{ list?: GmgnTraderRaw[] }>("/v1/market/token_top_traders", {
      chain: "sol",
      address: MULO_MINT,
      limit: "20",
      order_by: "buy_volume_cur",
      direction: "desc",
    }),
  ]);

  if (!info && !traders) return null;

  const price = info?.price as { price?: unknown } | undefined;
  const walletTagsRaw = (info?.wallet_tags_stat ?? {}) as Record<
    string,
    unknown
  >;

  const intel: GmgnIntel = {
    available: true,
    symbol: typeof info?.symbol === "string" ? info.symbol : "MULO",
    name: typeof info?.name === "string" ? info.name : null,
    logo: typeof info?.logo === "string" && info.logo !== "" ? info.logo : null,
    holderCount: toNumOrNull(info?.holder_count),
    launchpadProgress: toNumOrNull(info?.launchpad_progress),
    priceUsd: toNumOrNull(price?.price),
    walletTags: {
      smart: toNum(walletTagsRaw.smart_wallets),
      renowned: toNum(walletTagsRaw.renowned_wallets),
      whale: toNum(walletTagsRaw.whale_wallets),
      sniper: toNum(walletTagsRaw.sniper_wallets),
      rat: toNum(walletTagsRaw.rat_trader_wallets),
      bundler: toNum(walletTagsRaw.bundler_wallets),
      fresh: toNum(walletTagsRaw.fresh_wallets),
      creator: toNum(walletTagsRaw.creator_wallets),
      top: toNum(walletTagsRaw.top_wallets),
    },
    traders: (traders?.list ?? [])
      .filter(
        (t) =>
          t?.address &&
          t.address !== MULO_MINT &&
          t.address !== MULO_BONDING_CURVE
      )
      .map(normalizeTrader),
  };
  intelCache = { at: Date.now(), value: intel };
  return intel;
}