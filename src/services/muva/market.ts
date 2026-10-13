import { PublicKey } from "@solana/web3.js";
import { DynamicBondingCurveClient } from "@meteora-ag/dynamic-bonding-curve-sdk";
import { getServerConnection } from "@/services/solana/server";
import { MUVA } from "@/lib/muva";

let solUsdCache: { at: number; price: number | null } = { at: 0, price: null };

export interface MuvaMarketSnapshot {
  status: "ready" | "unavailable";
  error?: string;
  solUsd: number | null;
  pool: {
    enabled: boolean;
    curveComplete: boolean;
    priceSol: number;
    priceUsd: number | null;
    marketCapSol: number;
    marketCapUsd: number | null;
    liquiditySol: number;
    liquidityUsd: number | null;
    progressPct: number;
    migrationThresholdSol: number | null;
    baseReserve: number;
    quoteReserve: number;
  };
  metadata: {
    name: string;
    symbol: string;
    mint: string;
    pool: string;
    config: string;
    baseVault: string;
    quoteVault: string;
    creator: string;
    description: string;
  };
}

export async function fetchSolUsd(): Promise<number | null> {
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

export async function fetchMuvaMarketSummary(): Promise<MuvaMarketSnapshot> {
  const connection = getServerConnection();
  const client = DynamicBondingCurveClient.create(connection, "confirmed");
  const pool = new PublicKey(MUVA.pool);

  try {
    const [poolState, migrationThresholdLamports, solUsd, baseBal, quoteBal] =
      await Promise.all([
        client.state.getPool(pool),
        client.state.getPoolMigrationQuoteThreshold(pool).catch(() => null),
        fetchSolUsd(),
        connection
          .getTokenAccountBalance(new PublicKey(MUVA.baseVault))
          .then((r) => (r.value ? Number(r.value.uiAmount) : 0))
          .catch(() => 0),
        connection
          .getTokenAccountBalance(new PublicKey(MUVA.quoteVault))
          .then((r) => (r.value ? Number(r.value.uiAmount) : 0))
          .catch(() => 0),
      ]);

    const baseReserve = baseBal;
    const quoteReserve = quoteBal;

    const poolQuoteReserveLamports =
      poolState?.poolState?.quoteReserve
        ? Number(poolState.poolState.quoteReserve.toString())
        : 0;
    const curveComplete =
      migrationThresholdLamports !== null &&
      poolQuoteReserveLamports >= migrationThresholdLamports.toNumber();

    // No live market trades on this contract after migration: the residual
    // ratio is dust math, not a price. Quoting it (and a market cap
    // extrapolated from it) next to "no live market" is a contradiction,
    // so price and market cap go dark while reserves stay real.
    let priceSol = 0;
    if (!curveComplete && baseReserve > 0 && quoteReserve > 0) {
      priceSol = quoteReserve / baseReserve;
    }
    const marketCapSol = priceSol * MUVA.totalSupply;
    const priceUsd = solUsd !== null && priceSol > 0 ? priceSol * solUsd : null;
    const marketCapUsd = solUsd !== null && marketCapSol > 0 ? marketCapSol * solUsd : null;
    const liquiditySol = quoteReserve;
    const liquidityUsd = solUsd !== null ? liquiditySol * solUsd : null;

    const migrationThresholdSol =
      migrationThresholdLamports !== null
        ? migrationThresholdLamports.toNumber() / 10 ** MUVA.quoteDecimals
        : null;

    const progressPct =
      migrationThresholdSol !== null && migrationThresholdSol > 0
        ? Math.min(100, Math.max(0, (quoteReserve / migrationThresholdSol) * 100))
        : 0;

    return {
      status: "ready",
      solUsd,
      pool: {
        enabled: true,
        curveComplete,
        priceSol,
        priceUsd,
        marketCapSol,
        marketCapUsd,
        liquiditySol,
        liquidityUsd,
        progressPct: curveComplete ? 100 : progressPct,
        migrationThresholdSol,
        baseReserve,
        quoteReserve,
      },
      metadata: {
        name: MUVA.name,
        symbol: MUVA.symbol,
        mint: MUVA.mint,
        pool: MUVA.pool,
        config: MUVA.config,
        baseVault: MUVA.baseVault,
        quoteVault: MUVA.quoteVault,
        creator: MUVA.creator,
        description:
          "Mulo Vault (MUVA) is MuloCoin's treasury and ecosystem token, launched through Meteora DBC with a fixed 1 billion token supply. MUVA uses a dynamic bonding curve with automatic migration at the configured market-cap threshold. Defined swap and creation fees contribute to the MuloCoin treasury, supporting continued ecosystem development and future initiatives.",
      },
    };
  } catch (error) {
    return {
      status: "unavailable",
      error: error instanceof Error ? error.message : String(error),
      solUsd: null,
      pool: {
        enabled: false,
        curveComplete: false,
        priceSol: 0,
        priceUsd: null,
        marketCapSol: 0,
        marketCapUsd: null,
        liquiditySol: 0,
        liquidityUsd: null,
        progressPct: 0,
        migrationThresholdSol: null,
        baseReserve: 0,
        quoteReserve: 0,
      },
      metadata: {
        name: MUVA.name,
        symbol: MUVA.symbol,
        mint: MUVA.mint,
        pool: MUVA.pool,
        config: MUVA.config,
        baseVault: MUVA.baseVault,
        quoteVault: MUVA.quoteVault,
        creator: MUVA.creator,
        description: "",
      },
    };
  }
}