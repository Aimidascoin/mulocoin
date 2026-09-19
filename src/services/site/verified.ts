import { assertServerOnly } from "@/lib/server-safe";
import { MULOCOIN } from "@/lib/mulocoin";
import { PublicKey } from "@solana/web3.js";
import { getServerConnection } from "@/services/solana/server";
import { fetchPublicMarketData } from "@/services/market/server-market";
import { buildTrustPack } from "@/services/trust/pack";
import { fetchRecentTrades } from "@/services/trades/feed";

assertServerOnly();

const CACHE_MS = 45_000;

let snapshotCache: {
  at: number;
  value: VerifiedSnapshot | null;
} = { at: 0, value: null };

export interface VerifiedSnapshot {
  at: number | null;
  priceUsd: number | null;
  priceSol: number | null;
  curveSol: number | null;
  curveTarget: number | null;
  curvePct: number | null;
  mintAuthorityRenounced: boolean | null;
  freezeAuthorityNone: boolean | null;
  rugcheckScore: number | null;
  rugcheckRisks: number | null;
  concentrationPct: number | null;
  holderCount: number | null;
  confirmedTrades: number | null;
  tradingEnabled: boolean | null;
}

const EMPTY: VerifiedSnapshot = {
  at: null,
  priceUsd: null,
  priceSol: null,
  curveSol: null,
  curveTarget: null,
  curvePct: null,
  mintAuthorityRenounced: null,
  freezeAuthorityNone: null,
  rugcheckScore: null,
  rugcheckRisks: null,
  concentrationPct: null,
  holderCount: null,
  confirmedTrades: null,
  tradingEnabled: null,
};

async function countHolderAccounts(): Promise<number | null> {
  try {
    const connection = getServerConnection();
    const { value } = await connection.getTokenLargestAccounts(
      new PublicKey(MULOCOIN.mint)
    );
    return value.length;
  } catch {
    return null;
  }
}

export async function fetchVerifiedSnapshot(): Promise<VerifiedSnapshot | null> {
  if (snapshotCache.value && Date.now() - snapshotCache.at < CACHE_MS) {
    return snapshotCache.value;
  }

  const settled = await Promise.allSettled([
    fetchPublicMarketData(),
    buildTrustPack(),
    countHolderAccounts(),
    fetchRecentTrades({}),
  ]);

  const [marketRes, trustRes, holderRes, tradesRes] = settled;

  const market = marketRes.status === "fulfilled" ? marketRes.value : null;
  const trust = trustRes.status === "fulfilled" ? trustRes.value : null;
  const holderCount =
    holderRes.status === "fulfilled" ? holderRes.value : null;
  const trades =
    tradesRes.status === "fulfilled" ? tradesRes.value : null;

  if (!market && !trust && holderCount === null && !trades) {
    snapshotCache = { at: Date.now(), value: EMPTY };
    return EMPTY;
  }

  const mk = market?.market ?? null;
  const curveTarget =
    mk && mk.progress > 0
      ? Math.round((mk.virtualSolReserves / mk.progress) * 100)
      : 85;

  const snapshot: VerifiedSnapshot = {
    at: Date.now(),
    priceUsd: mk?.priceUsd ?? null,
    priceSol: mk?.priceSol ?? null,
    curveSol: mk?.virtualSolReserves ?? null,
    curveTarget,
    curvePct: mk?.progress ?? null,
    mintAuthorityRenounced:
      trust === null ? null : trust.mintAuthority === null,
    freezeAuthorityNone: trust === null ? null : trust.freezeAuthority === null,
    rugcheckScore: trust?.rugcheck?.score100 ?? null,
    rugcheckRisks: trust?.rugcheck?.risks?.length ?? null,
    concentrationPct: trust?.nonPoolConcentrationPct ?? null,
    holderCount,
    confirmedTrades: trades?.trades?.length ?? null,
    tradingEnabled: market?.tradingEnabled ?? null,
  };

  snapshotCache = { at: Date.now(), value: snapshot };
  return snapshot;
}