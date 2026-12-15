import { assertServerOnly } from "@/lib/server-safe";
import { MULOCOIN } from "@/lib/mulocoin";
import { PublicKey } from "@solana/web3.js";
import { getServerConnection } from "@/services/solana/server";
import { fetchPublicMarketData } from "@/services/market/server-market";
import { buildTrustPack } from "@/services/trust/pack";
import { fetchRecentTrades } from "@/services/trades/feed";
import { bondingCurvePda } from "@/lib/trading/pumpfun/constants";
import { fromBaseUnits } from "@/lib/formatting";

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
  creatorPct: number | null;
  holderCount: number | null;
  confirmedTrades: number | null;
  tradingEnabled: boolean | null;
  supplyCirculating: number | null;
  supplyLocked: number | null;
  supplySymbol: string | null;
}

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

async function fetchSupplyFacts(): Promise<{
  circulating: number;
  locked: number;
  symbol: string;
} | null> {
  try {
    const connection = getServerConnection();
    const mint = new PublicKey(MULOCOIN.mint);
    const accounts = await connection.getParsedTokenAccountsByOwner(
      bondingCurvePda(mint),
      { mint }
    );
    let locked = 0;
    for (const { account } of accounts.value) {
      const base = (
        account.data as {
          parsed?: { info?: { tokenAmount?: { amount?: string } } };
        }
      )?.parsed?.info?.tokenAmount?.amount;
      if (base) locked += fromBaseUnits(Number(base), MULOCOIN.decimals);
    }
    return {
      circulating: Math.round(Math.max(0, MULOCOIN.totalSupply - locked)),
      locked,
      symbol: MULOCOIN.ticker,
    };
  } catch {
    return null;
  }
}

export async function fetchVerifiedSnapshot(): Promise<VerifiedSnapshot | null> {
  if (snapshotCache.value && Date.now() - snapshotCache.at < CACHE_MS) {
    return snapshotCache.value;
  }

  let snapshot = await computeSnapshot();
  // Retry once when the snapshot is empty OR a key trust field missed
  // (transient RugCheck/USD-quote failures are common); keep whichever
  // attempt filled more fields so SSR/ISR pages rarely bake in gaps.
  const filled = (s: VerifiedSnapshot) =>
    Object.values(s).filter((v) => v !== null).length;
  if (
    isEmpty(snapshot) ||
    snapshot.rugcheckScore === null ||
    snapshot.priceUsd === null
  ) {
    await new Promise((r) => setTimeout(r, 600));
    const retry = await computeSnapshot();
    if (filled(retry) > filled(snapshot)) {
      snapshot = retry;
    }
  }

  if (!isEmpty(snapshot)) {
    snapshotCache = { at: Date.now(), value: snapshot };
  }
  return snapshot;
}

function isEmpty(s: VerifiedSnapshot): boolean {
  return (
    s.priceUsd === null &&
    s.priceSol === null &&
    s.curveSol === null &&
    s.mintAuthorityRenounced === null &&
    s.freezeAuthorityNone === null &&
    s.rugcheckScore === null &&
    s.holderCount === null &&
    s.confirmedTrades === null &&
    s.tradingEnabled === null
  );
}

async function computeSnapshot(): Promise<VerifiedSnapshot> {
  const settled = await Promise.allSettled([
    fetchPublicMarketData(),
    buildTrustPack(),
    countHolderAccounts(),
    fetchRecentTrades({}),
    fetchSupplyFacts(),
  ]);

  const [marketRes, trustRes, holderRes, tradesRes, supplyRes] = settled;

  const market = marketRes.status === "fulfilled" ? marketRes.value : null;
  const trust = trustRes.status === "fulfilled" ? trustRes.value : null;
  const holderCount =
    holderRes.status === "fulfilled" ? holderRes.value : null;
  const trades =
    tradesRes.status === "fulfilled" ? tradesRes.value : null;
  const supply = supplyRes.status === "fulfilled" ? supplyRes.value : null;

  const mk = market?.market ?? null;
  const curveTarget = MULOCOIN.graduationTargetSol;

  return {
    at: mk ? Date.now() : null,
    priceUsd: mk?.priceUsd ?? null,
    priceSol: mk?.priceSol ?? null,
    curveSol: mk?.realSolReserves ?? null,
    curveTarget,
    curvePct: mk?.progress ?? null,
    mintAuthorityRenounced:
      trust === null ? null : trust.mintAuthority === null,
    freezeAuthorityNone: trust === null ? null : trust.freezeAuthority === null,
    rugcheckScore: trust?.rugcheck?.score100 ?? null,
    rugcheckRisks: trust?.rugcheck?.risks?.length ?? null,
    concentrationPct: trust?.nonPoolConcentrationPct ?? null,
    creatorPct: trust?.creator?.holdingPct ?? null,
    holderCount,
    confirmedTrades: trades?.trades?.length ?? null,
    tradingEnabled: market?.tradingEnabled ?? null,
    supplyCirculating: supply?.circulating ?? null,
    supplyLocked: supply?.locked ?? null,
    supplySymbol: supply?.symbol ?? null,
  };
}

export interface InitialSupplyData {
  totalSupply: number;
  circulatingSupply: number;
  lockedInCurve: number;
  burned: number;
  symbol: string;
  mint: string;
}

/**
 * Seed shape for client supply panels (LiveSupplyPanel via useSupply):
 * lets server pages render real supply numbers in the initial HTML
 * instead of a loading state. Returns null when the snapshot has no
 * supply facts, so panels fall back to their normal loading flow.
 */
export function initialSupplyFromSnapshot(
  snapshot: VerifiedSnapshot | null
): InitialSupplyData | null {
  if (
    !snapshot ||
    snapshot.supplyCirculating === null ||
    snapshot.supplyLocked === null
  ) {
    return null;
  }
  const totalSupply = MULOCOIN.totalSupply;
  return {
    totalSupply,
    circulatingSupply: snapshot.supplyCirculating,
    lockedInCurve: snapshot.supplyLocked,
    burned: Math.max(
      0,
      totalSupply - snapshot.supplyCirculating - snapshot.supplyLocked
    ),
    symbol: snapshot.supplySymbol ?? MULOCOIN.ticker,
    mint: MULOCOIN.mint,
  };
}