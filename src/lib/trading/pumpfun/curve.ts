import { PublicKey } from "@solana/web3.js";
import type { Connection } from "@solana/web3.js";
import { assertServerOnly } from "@/lib/server-safe";
import { MULOCOIN } from "@/lib/mulocoin";
import {
  bondingCurvePda,
  PUMP_PROGRAM_ID,
  SOL_DECIMALS,
} from "@/lib/trading/pumpfun/constants";
import type { TokenMarket } from "@/lib/trading/types";

assertServerOnly();

export interface BondingCurveState {
  virtualTokenReserves: bigint;
  virtualSolReserves: bigint;
  realTokenReserves: bigint;
  realSolReserves: bigint;
  tokenTotalSupply: bigint;
  complete: boolean;
  creator: string;
}

const CURVE_DATA_MIN_LENGTH = 8 + 8 * 5 + 1 + 32;

export function parseBondingCurveData(data: Uint8Array): BondingCurveState {
  if (data.length < CURVE_DATA_MIN_LENGTH) {
    throw new Error("Bonding curve account data is too short to parse.");
  }
  const view = new DataView(
    data.buffer,
    data.byteOffset,
    data.byteLength
  );
  let offset = 8;
  const virtualTokenReserves = view.getBigUint64(offset, true);
  offset += 8;
  const virtualSolReserves = view.getBigUint64(offset, true);
  offset += 8;
  const realTokenReserves = view.getBigUint64(offset, true);
  offset += 8;
  const realSolReserves = view.getBigUint64(offset, true);
  offset += 8;
  const tokenTotalSupply = view.getBigUint64(offset, true);
  offset += 8;
  const complete = view.getUint8(offset) === 1;
  offset += 1;
  const creator = new PublicKey(data.subarray(offset, offset + 32)).toBase58();
  return {
    virtualTokenReserves,
    virtualSolReserves,
    realTokenReserves,
    realSolReserves,
    tokenTotalSupply,
    complete,
    creator,
  };
}

export interface PumpFunCurveRead {
  state: BondingCurveState | null;
  bondingCurve: string;
  ownerMatches: boolean;
  error?: string;
}

export async function readBondingCurve(
  connection: Connection,
  mint: PublicKey
): Promise<PumpFunCurveRead> {
  const bondingCurve = bondingCurvePda(mint).toBase58();
  try {
    const info = await connection.getAccountInfo(bondingCurvePda(mint));
    if (!info) {
      return { state: null, bondingCurve, ownerMatches: false };
    }
    const ownerMatches = info.owner.equals(PUMP_PROGRAM_ID);
    if (!ownerMatches) {
      return { state: null, bondingCurve, ownerMatches: false };
    }
    const state = parseBondingCurveData(info.data);
    return { state, bondingCurve, ownerMatches };
  } catch (err) {
    return {
      state: null,
      bondingCurve,
      ownerMatches: false,
      error: err instanceof Error ? err.message : "Bonding curve read failed",
    };
  }
}

function toUi(value: bigint, decimals: number): number {
  const base = 10 ** decimals;
  return Number(value) / base;
}

export function buildPumpFunMarket(
  state: BondingCurveState,
  mint: string,
  bondingCurve: string
): TokenMarket {
  const virtualSol = toUi(state.virtualSolReserves, SOL_DECIMALS);
  const virtualToken = toUi(state.virtualTokenReserves, MULOCOIN.decimals);
  const realSol = toUi(state.realSolReserves, SOL_DECIMALS);
  const priceSOL =
    virtualSol > 0 && virtualToken > 0 ? virtualSol / virtualToken : 0;
  const progress = Math.min(
    100,
    Math.max(
      0,
      MULOCOIN.graduationTargetSol > 0
        ? (realSol / MULOCOIN.graduationTargetSol) * 100
        : 0
    )
  );

  return {
    marketId: mint,
    name: MULOCOIN.name,
    baseSymbol: MULOCOIN.ticker,
    quoteSymbol: "SOL",
    baseMint: mint,
    bondingCurveAddress: bondingCurve,
    creator: state.creator,
    decimals: MULOCOIN.decimals,
    price: 0,
    priceSOL,
    virtualSolReserves: virtualSol,
    virtualTokenReserves: virtualToken,
    realSolReserves: toUi(state.realSolReserves, SOL_DECIMALS),
    realTokenReserves: toUi(state.realTokenReserves, MULOCOIN.decimals),
    graduated: state.complete,
    progress,
    imageUrl: null,
    createdAt: null,
  };
}

export function quoteFromCurve(
  side: "buy" | "sell",
  amount: number,
  market: TokenMarket
): { expectedOut: number; priceImpactPct: number } | null {
  const s = market.virtualSolReserves;
  const t = market.virtualTokenReserves;
  if (s <= 0 || t <= 0 || !(amount > 0)) return null;

  const out =
    side === "buy" ? (t * amount) / (s + amount) : (s * amount) / (t + amount);
  if (!(out > 0)) return null;
  const spot = side === "buy" ? t / s : s / t;
  const exec = out / amount;
  const priceImpactPct = Math.max(0, (spot - exec) / spot) * 100;
  return { expectedOut: out, priceImpactPct };
}

export function slippageToPercent(slippage: number): number {
  return Number((slippage * 100).toFixed(4));
}

export function isMarketActive(market: TokenMarket): boolean {
  return (
    market.priceSOL > 0 ||
    market.virtualSolReserves > 0 ||
    market.realSolReserves > 0
  );
}
