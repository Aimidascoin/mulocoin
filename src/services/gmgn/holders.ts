import { assertServerOnly } from "@/lib/server-safe";
import { MULO_MINT, MULO_BONDING_CURVE } from "@/lib/constants";
import {
  classifyWallets,
  gmgnKeyConfigured,
} from "@/services/gmgn/intel";
import type { GmgnWalletClass } from "@/services/gmgn/intel-types";

assertServerOnly();

const GMGN_HOST = "https://openapi.gmgn.ai";
const GMGN_API_KEY = process.env.GMGN_API_KEY || "";

const HOLDERS_LIMIT = 30;
const MAX_ENRICHED = 5;
const CACHE_MS = 90_000;

let holderCache: { at: number; value: GmgnHoldersSnapshot | null } = {
  at: 0,
  value: null,
};

const enrichedByAddress = new Map<
  string,
  {
    fundFrom: string | null;
    fundFromAddress: string | null;
    fundAmount: number | null;
    createdTokenCount: number | null;
    name: string | null;
    twitter: string | null;
  }
>();

export interface GmgnHolder {
  address: string;
  addrType: number;
  name: string | null;
  twitter: string | null;
  tags: string[];
  topClass: GmgnWalletClass;
  balance: number;
  usdValue: number;
  supplyPct: number;
  buyTxCount: number;
  sellTxCount: number;
  buyVolumeUsd: number;
  sellVolumeUsd: number;
  avgCost: number | null;
  realizedProfit: number | null;
  unrealizedProfit: number | null;
  isOnCurve: boolean;
  isSuspicious: boolean;
  startHoldingAt: number | null;
  lastActive: number | null;
  fundFrom: string | null;
  fundFromAddress: string | null;
  fundAmount: number | null;
  createdTokenCount: number | null;
}

export interface GmgnHoldersSummary {
  available: boolean;
  holderCount: number | null;
  poolShare: number | null;
  burnShare: number | null;
  devShare: number | null;
  floatPct: number | null;
  degenerateFloat: boolean;
  top10: number | null;
  top20: number | null;
  tags: {
    smart: number;
    renowned: number;
    whale: number;
    sniper: number;
    rat: number;
    bundler: number;
    creator: number;
  };
}

export interface GmgnHoldersSnapshot {
  summary: GmgnHoldersSummary;
  holders: GmgnHolder[];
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

interface GmgnHolderRaw {
  address?: string;
  addr_type?: number;
  balance?: unknown;
  usd_value?: unknown;
  amount_percentage?: unknown;
  buy_tx_count_cur?: unknown;
  sell_tx_count_cur?: unknown;
  buy_volume_cur?: unknown;
  sell_volume_cur?: unknown;
  avg_cost?: unknown;
  realized_profit?: unknown;
  unrealized_profit?: unknown;
  is_on_curve?: unknown;
  is_suspicious?: unknown;
  start_holding_at?: unknown;
  last_active_timestamp?: unknown;
  maker_token_tags?: unknown[];
  name?: unknown;
  twitter_username?: unknown;
}

interface GmgnStatsRaw {
  wallet_address?: string;
  realized_profit?: unknown;
  buy?: unknown;
  sell?: unknown;
  bought_cost?: unknown;
  sold_income?: unknown;
  common?: {
    twitter_username?: string;
    name?: string;
    created_token_count?: number;
    fund_from?: string;
    fund_from_address?: string;
    fund_amount?: unknown;
  };
}

function normalizeHolder(raw: GmgnHolderRaw): GmgnHolder {
  const tags = (raw.maker_token_tags ?? [])
    .filter((t): t is string => typeof t === "string")
    .map((t) => t.toLowerCase());
  return {
    address: raw.address ?? "",
    addrType: toNum(raw.addr_type),
    name: typeof raw.name === "string" && raw.name !== "" ? raw.name : null,
    twitter:
      typeof raw.twitter_username === "string" && raw.twitter_username !== ""
        ? raw.twitter_username
        : null,
    tags,
    topClass: classifyWallets(tags.length > 0 ? tags : ["other"]),
    balance: toNum(raw.balance),
    usdValue: toNum(raw.usd_value),
    supplyPct: toNum(raw.amount_percentage),
    buyTxCount: toNum(raw.buy_tx_count_cur),
    sellTxCount: toNum(raw.sell_tx_count_cur),
    buyVolumeUsd: toNum(raw.buy_volume_cur),
    sellVolumeUsd: toNum(raw.sell_volume_cur),
    avgCost: toNumOrNull(raw.avg_cost),
    realizedProfit: toNumOrNull(raw.realized_profit),
    unrealizedProfit: toNumOrNull(raw.unrealized_profit),
    isOnCurve: Boolean(raw.is_on_curve),
    isSuspicious: Boolean(raw.is_suspicious),
    startHoldingAt: toNumOrNull(raw.start_holding_at),
    lastActive: toNumOrNull(raw.last_active_timestamp),
    fundFrom: null,
    fundFromAddress: null,
    fundAmount: null,
    createdTokenCount: null,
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
    const timer = setTimeout(() => controller.abort(), 10_000);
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

async function enrichWallet(
  address: string
): Promise<
  Pick<
    GmgnHolder,
    | "fundFrom"
    | "fundFromAddress"
    | "fundAmount"
    | "createdTokenCount"
    | "name"
    | "twitter"
  >
> {
  const stats = await gmgnGet<GmgnStatsRaw>(
    "/v1/user/wallet_stats",
    { chain: "sol", wallet_address: address, period: "7d" }
  );
  const common = stats?.common;
  return {
    fundFrom:
      typeof common?.fund_from === "string" && common.fund_from !== ""
        ? common.fund_from
        : null,
    fundFromAddress:
      typeof common?.fund_from_address === "string" &&
      common.fund_from_address !== ""
        ? common.fund_from_address
        : null,
    fundAmount: toNumOrNull(common?.fund_amount),
    createdTokenCount: toNumOrNull(common?.created_token_count),
    name:
      typeof common?.name === "string" && common.name !== "" ? common.name : null,
    twitter:
      typeof common?.twitter_username === "string" &&
      common.twitter_username !== ""
        ? common.twitter_username
        : null,
  };
}

export async function fetchGmgnHolders(): Promise<GmgnHoldersSnapshot | null> {
  if (!gmgnKeyConfigured()) return null;
  if (holderCache.value && Date.now() - holderCache.at < CACHE_MS) {
    return holderCache.value;
  }

  const data = await gmgnGet<{ list?: GmgnHolderRaw[] }>(
    "/v1/market/token_top_holders",
    {
      chain: "sol",
      address: MULO_MINT,
      limit: String(HOLDERS_LIMIT),
      order_by: "amount_percentage",
      direction: "desc",
    }
  );

  const rawList = (data?.list ?? []).filter(
    (h) => typeof h?.address === "string" && h.address !== MULO_MINT
  );

  const holders = rawList.map(normalizeHolder);

  const enrichedList: GmgnHolder[] = [];
  let enrichedThisRun = false;
  for (let i = 0; i < holders.length; i += 1) {
    const holder = holders[i];
    const cachedExtra = enrichedByAddress.get(holder.address);
    if (cachedExtra) {
      enrichedList.push({
        ...holder,
        fundFrom: cachedExtra.fundFrom,
        fundFromAddress: cachedExtra.fundFromAddress,
        fundAmount: cachedExtra.fundAmount,
        createdTokenCount: cachedExtra.createdTokenCount,
        name: holder.name ?? cachedExtra.name,
        twitter: holder.twitter ?? cachedExtra.twitter,
      });
      continue;
    }
    if (
      !enrichedThisRun &&
      holder.addrType === 0 &&
      enrichedByAddress.size < MAX_ENRICHED
    ) {
      enrichedThisRun = true;
      const extra = await enrichWallet(holder.address);
      const merged: GmgnHolder = {
        ...holder,
        fundFrom: extra.fundFrom,
        fundFromAddress: extra.fundFromAddress,
        fundAmount: extra.fundAmount,
        createdTokenCount: extra.createdTokenCount,
        name: holder.name ?? extra.name,
        twitter: holder.twitter ?? extra.twitter,
      };
      if (
        extra.fundFrom ||
        extra.fundFromAddress ||
        extra.createdTokenCount != null
      ) {
        enrichedByAddress.set(holder.address, {
          fundFrom: extra.fundFrom,
          fundFromAddress: extra.fundFromAddress,
          fundAmount: extra.fundAmount,
          createdTokenCount: extra.createdTokenCount,
          name: extra.name,
          twitter: extra.twitter,
        });
      }
      enrichedList.push(merged);
      continue;
    }
    enrichedList.push(holder);
  }

  const supply =
    enrichedList.reduce((acc, h) => acc + Math.max(h.supplyPct, 0), 0) || 1;

  const pool = enrichedList.find(
    (h) => h.addrType === 2 || h.address === MULO_BONDING_CURVE
  );
  const burn = enrichedList.find((h) => h.addrType === 1);
  const dev = enrichedList.find(
    (h) => h.tags.includes("creator") || h.tags.includes("dev")
  );

  const poolShare = pool ? Math.max(pool.supplyPct, 0) : null;
  const burnShare = burn ? Math.max(burn.supplyPct, 0) : null;
  const devShare = dev ? Math.max(dev.supplyPct, 0) : null;

  const top10 = enrichedList.slice(0, 10).reduce((a, h) => a + h.supplyPct, 0);
  const top20 = enrichedList.slice(0, 20).reduce((a, h) => a + h.supplyPct, 0);

  const floatPct = Math.max(
    (1 - (poolShare ?? 0) - (burnShare ?? 0)) / supply,
    0
  );
  const degenerateFloat = floatPct < 0.02;

  const countTags = (pred: (h: GmgnHolder) => boolean) =>
    enrichedList.filter(pred).length;

  const summary: GmgnHoldersSummary = {
    available: true,
    holderCount: rawList.length,
    poolShare,
    burnShare,
    devShare,
    floatPct,
    degenerateFloat,
    top10,
    top20,
    tags: {
      smart: countTags((h) => h.topClass === "smart"),
      renowned: countTags((h) => h.topClass === "kol"),
      whale: countTags((h) => h.topClass === "whale"),
      sniper: countTags((h) => h.topClass === "sniper"),
      rat: countTags((h) => h.topClass === "rat"),
      bundler: countTags((h) => h.topClass === "bundler"),
      creator: countTags((h) => h.topClass === "creator"),
    },
  };

  const snapshot: GmgnHoldersSnapshot = { summary, holders: enrichedList };
  holderCache = { at: Date.now(), value: snapshot };
  return snapshot;
}