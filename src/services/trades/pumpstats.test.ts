import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { PublicKey } from "@solana/web3.js";
import { findPumpFunTrades } from "@/services/trades/pumpstats";
import { MULO_MINT } from "@/lib/constants";
import { bondingCurvePda } from "@/lib/trading/pumpfun/constants";

const CURVE = bondingCurvePda(new PublicKey(MULO_MINT)).toBase58();
const TRADER_BUY = "CjuMwbNp1fR2MKLiSFA1PqJJfYN6My3BkDHaj8zQLQKn";
const TRADER_SELL = "J4tR3zvxUrQqMbZ1y6dVJEhGjTb9JSZg9KqH2wLpnQmE";

const PUMP = "6EF8rrecthR5Dkzon8Nwu78hRvfCKubJ14M5uBEwF6P";

function key(addr: string) {
  return { toBase58: () => addr };
}

function mkTx({
  blockTime,
  curveStartSolLamports,
  curveSolDeltaLamports,
  curveStartMulo,
  trader,
  traderMuloDelta,
  curveMuloDelta,
  instruction,
}: {
  blockTime: number;
  curveStartSolLamports: number;
  curveSolDeltaLamports: number;
  curveStartMulo: number;
  trader: string;
  traderMuloDelta: number;
  curveMuloDelta: number;
  instruction: string;
}) {
  const traderStartMulo = 0;
  const traderPostMulo = traderMuloDelta;
  const preCurveSol = curveStartSolLamports;
  const postCurveSol = curveStartSolLamports + curveSolDeltaLamports;
  if (curveSolDeltaLamports === 0) {
    throw new Error("curveSolDeltaLamports must be non-zero (fill price)");
  }
  return {
    blockTime,
    meta: {
      err: null,
      preBalances: [0, preCurveSol],
      postBalances: [0, postCurveSol],
      preTokenBalances: [
        {
          accountIndex: 0,
          mint: MULO_MINT,
          owner: trader,
          uiTokenAmount: {
            amount: traderStartMulo.toString(),
            decimals: 6,
          },
        },
        {
          accountIndex: 2,
          mint: MULO_MINT,
          owner: CURVE,
          uiTokenAmount: { amount: String(curveStartMulo), decimals: 6 },
        },
      ],
      postTokenBalances: [
        {
          accountIndex: 0,
          mint: MULO_MINT,
          owner: trader,
          uiTokenAmount: {
            amount: traderPostMulo.toString(),
            decimals: 6,
          },
        },
        {
          accountIndex: 2,
          mint: MULO_MINT,
          owner: CURVE,
          uiTokenAmount: {
            amount: String(curveStartMulo + curveMuloDelta),
            decimals: 6,
          },
        },
      ],
      logMessages: [
        `Program ${PUMP} invoke [1]`,
        `Program log: Instruction: ${instruction}`,
      ],
    },
    transaction: {
      message: {
        staticAccountKeys: [key(trader), key(CURVE)],
      },
    },
  };
}

vi.mock("@/services/solana/server", () => {
  return {
    getServerConnection: vi.fn(),
    getServerRpcUrls: () => ["https://mock.invalid"],
  };
});

import { getServerConnection } from "@/services/solana/server";

describe("findPumpFunTrades", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("counts buys and sells, pricing from the curve", async () => {
    const buyTx = mkTx({
      blockTime: 1_790_081_360,
      curveStartSolLamports: 3_000_000_000,
      curveSolDeltaLamports: 2_399_140,
      curveStartMulo: 100_000_000_000_000,
      trader: TRADER_BUY,
      traderMuloDelta: 80_596_383_452,
      curveMuloDelta: -80_596_383_452,
      instruction: "BuyExactQuoteInV2",
    });
    const sellTx = mkTx({
      blockTime: 1_789_208_645,
      curveStartSolLamports: 10_000_000_000,
      curveSolDeltaLamports: -2_809_859,
      curveStartMulo: 1_000_000_000_000_000,
      trader: TRADER_SELL,
      traderMuloDelta: -100_000_000_000,
      curveMuloDelta: 100_000_000_000,
      instruction: "Sell",
    });

    const mockGetTransaction = vi
      .fn()
      .mockResolvedValueOnce(buyTx)
      .mockResolvedValueOnce(sellTx);

    const mockConnection = {
      getSignaturesForAddress: async () => [
        { signature: "sig-buy", blockTime: 1_790_081_360 },
        { signature: "sig-sell", blockTime: 1_789_208_645 },
      ],
      getParsedTransaction: mockGetTransaction,
    };

    vi.mocked(getServerConnection).mockReturnValue(
      mockConnection as never
    );

    const stats = await findPumpFunTrades();

    expect(stats.available).toBe(true);
    expect(stats.buys).toBe(1);
    expect(stats.sells).toBe(1);
    expect(stats.buyers).toBe(1);
    expect(stats.sellers).toBe(1);
    expect(stats.buyVolumeSol).toBeCloseTo(0.00239914, 8);
    expect(stats.sellVolumeSol).toBeCloseTo(0.002809859, 8);
    expect(mockGetTransaction).toHaveBeenCalledTimes(2);
  });
});