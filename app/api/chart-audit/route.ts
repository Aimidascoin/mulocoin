import { NextResponse } from "next/server";
import { LAMPORTS_PER_SOL, PublicKey } from "@solana/web3.js";
import { fetchPublicMarketData } from "@/services/market/server-market";
import { candleIntervalSeconds, fetchCandles } from "@/services/market/candles";
import { getLiquidStakingAdapter } from "@/services/liquid-staking";
import { getServerConnection } from "@/services/solana/server";
import type {
  AuditCandlesInput,
  AuditMarketInput,
  AuditPositionInput,
} from "@/lib/chart-audit/audit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const PUBKEY_RE = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;
const VALID_INTERVALS = new Set(["1m", "5m", "15m", "1H", "4H", "1D", "1W"]);

/**
 * Independent, fresh read of every source the charts depend on. Deliberately
 * does NOT reuse the client's cached responses: the whole point is to compare
 * what the charts draw against a second opinion taken right now.
 */
export async function GET(request: Request) {
  const url = new URL(request.url);
  const wallet = url.searchParams.get("wallet");
  const network = url.searchParams.get("network") === "devnet" ? "devnet" : "mainnet-beta";
  const intervalParam = url.searchParams.get("interval") ?? "1m";
  const interval = VALID_INTERVALS.has(intervalParam) ? intervalParam : "1m";
  const intervalSec = candleIntervalSeconds(interval);

  const marketPromise = fetchPublicMarketData().then(
    (m): AuditMarketInput => ({
      status: m.status,
      source:
        m.status === "ready" && m.market
          ? m.market.priceSource !== "none"
            ? m.market.priceSource
            : m.market.priceUsdSource
          : "none",
      priceSol: m.market?.priceSol ?? null,
      priceUsd: m.market?.priceUsd ?? null,
      updatedAt: m.updatedAt,
    })
  );

  const candlesPromise = fetchCandles(interval).then(
    (r): AuditCandlesInput => {
      const candles = r.candles;
      const last = candles.length ? candles[candles.length - 1] : null;
      return {
        status: r.status,
        source: r.status === "ready" && candles.length ? "onchain" : "none",
        interval,
        intervalSec,
        count: candles.length,
        lastTime: last ? last.time : null,
        lastClose: last ? last.close : null,
      };
    }
  );

  const stakeParam = url.searchParams.get("stake");
  const stakePubkeys = (stakeParam ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter((s) => PUBKEY_RE.test(s))
    .slice(0, 20);

  const [marketSettled, candlesSettled, positions] = await Promise.all([
    marketPromise.then((value) => ({ ok: true as const, value })).catch(() => null),
    candlesPromise.then((value) => ({ ok: true as const, value })).catch(() => null),
    readPositions(wallet, network, stakePubkeys),
  ]);

  return NextResponse.json(
    {
      success: true,
      data: {
        checkedAt: Date.now(),
        // No simulation switch exists: the app only ever reports real mainnet data.
        demoMode: false,
        market: marketSettled?.value ?? null,
        candles: candlesSettled?.value ?? null,
        positions,
      },
    },
    { headers: { "Cache-Control": "no-store" } }
  );
}

async function readPositions(
  wallet: string | null,
  network: "mainnet-beta" | "devnet",
  stakePubkeys: string[]
): Promise<AuditPositionInput | null> {
  if (!wallet || !PUBKEY_RE.test(wallet)) return null;

  const balances: Record<string, number> = {};
  const sources: string[] = [];
  const ids = ["marinade", "jito"] as const;

  await Promise.all(
    ids.map(async (id) => {
      try {
        const adapter = getLiquidStakingAdapter(id);
        const position = await adapter.getPosition({ network, wallet });
        balances[id] = Number(position.solEquivalent) || 0;
        sources.push(id);
      } catch {
        // A failed provider read is not proof of demo data; leave it out of the
        // cross-check rather than inventing a zero balance.
      }
    })
  );

  // Re-read the exact stake accounts the growth chart drew from. Scanning all
  // stake accounts with a memcmp filter takes 8-20s and would starve a 3s poll.
  if (stakePubkeys.length > 0) {
    try {
      const accounts = await getServerConnection().getMultipleAccountsInfo(
        stakePubkeys.map((pk) => new PublicKey(pk)),
        "confirmed"
      );
      balances.native = accounts.reduce(
        (sum, a) => sum + (a ? a.lamports / LAMPORTS_PER_SOL : 0),
        0
      );
      sources.push("native");
    } catch {
      // Native read is best effort; liquid balances are the primary check.
    }
  }

  if (sources.length === 0) return null;
  return { source: sources.join(","), fetchedAt: Date.now(), balances };
}
