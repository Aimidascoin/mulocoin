import { PublicKey } from "@solana/web3.js";
import { MULOCOIN, MULO_INTEGER_SUPPLY } from "@/lib/mulocoin";
import { MULO_MINT } from "@/lib/constants";
import { getServerConnection } from "@/services/solana/server";
import { readBondingCurve, buildPumpFunMarket } from "@/lib/trading/pumpfun/curve";
import { bondingCurvePda } from "@/lib/trading/pumpfun/constants";
import { findPumpFunTrades } from "@/services/trades/pumpstats";
import { getPumpFunConfig } from "@/lib/pumpfun-config";
import { SOL_DECIMALS } from "@/lib/trading/pumpfun/constants";
import { fromBaseUnits } from "@/lib/formatting";
import type { PumpfunStatsData } from "@/hooks/usePumpfunStats";

let solUsdCache: { at: number; price: number | null } = {
  at: 0,
  price: null,
};

interface AccountWithOwner {
  address: string;
  amountBase: number;
  uiAmount: number;
  owner: string;
}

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

async function collectHolders(): Promise<{
  holders: AccountWithOwner[];
  external: AccountWithOwner[];
  error?: string;
}> {
  const connection = getServerConnection();
  const mint = new PublicKey(MULO_MINT);
  const curvePda = bondingCurvePda(mint).toBase58();
  const { value } = await connection.getTokenLargestAccounts(mint);

  const accounts: AccountWithOwner[] = [];
  for (const account of value) {
    try {
      const info = await connection.getParsedAccountInfo(account.address);
      const parsed = info.value
        ? (info.value.data as { parsed?: { info?: { owner?: string } } })
            .parsed?.info
        : null;
      const owner = parsed?.owner;
      if (!owner) continue;
      accounts.push({
        address: account.address.toBase58(),
        amountBase: Number(account.amount),
        uiAmount: Number(account.uiAmount ?? 0),
        owner,
      });
    } catch {
      continue;
    }
  }

  const protocolVaultOwners = new Set<string>();
  for (const a of accounts) {
    if (
      a.owner !== curvePda &&
      a.amountBase > Number(MULO_INTEGER_SUPPLY) * 0.5
    ) {
      protocolVaultOwners.add(a.owner);
    }
  }

  const external = accounts.filter(
    (a) => !protocolVaultOwners.has(a.owner) && a.owner !== curvePda
  );

  return { holders: accounts, external };
}

const UNAVAILABLE_AUDIT: NonNullable<PumpfunStatsData["audit"]> = {
  holders: null,
  externalHolders: null,
  top10Pct: null,
  devPct: null,
  snipers: null,
  bundlers: null,
  totalFeesSol: null,
  treasury: null,
};

async function computePumpfunStats(): Promise<PumpfunStatsData> {
  const supply = Number(MULO_INTEGER_SUPPLY);
  const tokenCount = MULOCOIN.totalSupply;

  try {
    const [solUsd, curve] = await Promise.all([
      fetchSolUsd(),
      readBondingCurve(getServerConnection(), new PublicKey(MULO_MINT)),
    ]);

    let priceSol = 0;
    let priceUsd = 0;
    let marketCapUsd = 0;
    let liquiditySol = 0;
    let graduationPct = 0;
    let realSolReserves = 0;
    let creator: string | null = null;
    let curveReady = false;

    if (curve.state) {
      const market = buildPumpFunMarket(curve.state, MULO_MINT, curve.bondingCurve);
      priceSol = market.priceSOL;
      priceUsd = solUsd !== null ? priceSol * solUsd : 0;
      marketCapUsd = priceUsd * tokenCount;
      realSolReserves = market.realSolReserves;
      liquiditySol = realSolReserves;
      graduationPct = market.progress;
      creator = curve.state.creator;
      curveReady = true;
    }

    const feeds = await findPumpFunTrades();

    const stats: PumpfunStatsData["stats"] = feeds.available
      ? {
          buys: feeds.buys,
          sells: feeds.sells,
          buyers: feeds.buyers,
          sellers: feeds.sellers,
          buyVolumeSol: feeds.buyVolumeSol,
          sellVolumeSol: feeds.sellVolumeSol,
          volumeSol: feeds.volumeSol,
          buyVolumeUsd: solUsd !== null ? feeds.buyVolumeSol * solUsd : null,
          sellVolumeUsd: solUsd !== null ? feeds.sellVolumeSol * solUsd : null,
          volumeUsd: solUsd !== null ? feeds.volumeSol * solUsd : null,
          priceChangePct: feeds.priceChangePct,
        }
      : {
          buys: 0,
          sells: 0,
          buyers: 0,
          sellers: 0,
          buyVolumeSol: 0,
          sellVolumeSol: 0,
          volumeSol: 0,
          buyVolumeUsd: null,
          sellVolumeUsd: null,
          volumeUsd: null,
          priceChangePct: { m5: null, h1: null, h24: null },
        };

    let audit: NonNullable<PumpfunStatsData["audit"]> = { ...UNAVAILABLE_AUDIT };

    try {
      const { holders, external } = await collectHolders();
      const sorted = [...external].sort((a, b) => b.amountBase - a.amountBase);
      const top10Base = sorted
        .slice(0, 10)
        .reduce((sum, h) => sum + h.amountBase, 0);
      const dev = creator ? sorted.find((h) => h.owner === creator) : undefined;
      audit = {
        holders: holders.length,
        externalHolders: sorted.length,
        top10Pct: supply > 0 ? (top10Base / supply) * 100 : null,
        devPct:
          supply > 0 && dev ? (dev.amountBase / supply) * 100 : 0,
        snipers: null,
        bundlers: null,
        totalFeesSol: null,
        treasury: null,
      };
    } catch {
      audit.holders = null;
    }

    const config = getPumpFunConfig();
    if (config.feesEnabled && config.partnerAddress) {
      try {
        const balance = await getServerConnection().getBalance(
          new PublicKey(config.partnerAddress)
        );
        audit.totalFeesSol =
          balance > 0 ? fromBaseUnits(balance, SOL_DECIMALS) : 0;
        audit.treasury = config.partnerAddress;
      } catch {
        audit.totalFeesSol = null;
      }
    }

    return {
      status: curveReady || feeds.available ? "ready" : "unavailable",
      stats,
      audit,
      pool: {
        pairedWith: "SOL",
        priceUsd: priceUsd > 0 ? priceUsd : null,
        priceSol: priceSol > 0 ? priceSol : null,
        marketCapUsd: marketCapUsd > 0 ? marketCapUsd : null,
        liquiditySol: liquiditySol > 0 ? liquiditySol : null,
        liquidityUsd:
          liquiditySol > 0 && solUsd !== null ? liquiditySol * solUsd : null,
        graduationPct,
      },
      solUsd,
    };
  } catch (err) {
    console.error("pumpstats failed:", err);
    return {
      status: "unavailable",
      stats: null,
      audit: { ...UNAVAILABLE_AUDIT },
      pool: null,
      solUsd: null,
      error: err instanceof Error ? err.message : String(err),
    };
  }
}

let statsCache: { promise: Promise<PumpfunStatsData>; expiresAt: number } | null = null;

/**
 * Cached (60s ready / 5s unavailable, promise-deduped) pumpfun stats.
 * The API route additionally applies CDN headers; server pages seeding
 * the homepage widget share this cache so the trade scan runs ~1x/min.
 */
export async function fetchPumpfunStats(): Promise<PumpfunStatsData> {
  const now = Date.now();
  if (statsCache && now < statsCache.expiresAt) {
    return statsCache.promise;
  }
  const promise = computePumpfunStats().then((result) => {
    statsCache = {
      promise,
      expiresAt:
        Date.now() + (result.status === "unavailable" ? 5_000 : 60_000),
    };
    return result;
  });
  statsCache = { promise, expiresAt: now + 60_000 };
  return promise;
}
