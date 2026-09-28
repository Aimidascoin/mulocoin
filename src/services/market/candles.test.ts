import { describe, it, expect } from "vitest";
import {
  buildCandlesFromSwaps,
  candleIntervalSeconds,
  parseSwapFromTransaction,
  type PumpfunTransaction,
} from "@/services/market/candles";

type SwapInput = {
  time: number;
  side: "buy" | "sell";
  amountSol: number;
  amountMulo: number;
};

describe("candleIntervalSeconds", () => {
  it("maps every supported interval", () => {
    expect(candleIntervalSeconds("1m")).toBe(60);
    expect(candleIntervalSeconds("5m")).toBe(300);
    expect(candleIntervalSeconds("15m")).toBe(900);
    expect(candleIntervalSeconds("1H")).toBe(3600);
    expect(candleIntervalSeconds("4H")).toBe(14400);
    expect(candleIntervalSeconds("1D")).toBe(86400);
    expect(candleIntervalSeconds("1W")).toBe(604800);
  });

  it("falls back to 60s for unknown intervals", () => {
    expect(candleIntervalSeconds("banana")).toBe(60);
  });
});

describe("buildCandlesFromSwaps", () => {
  it("returns empty for no swaps", () => {
    expect(buildCandlesFromSwaps([], 60)).toEqual([]);
  });

  it("buckets swaps into correct candles by interval", () => {
    const base = 1_700_000_000_000;
    const swaps: SwapInput[] = [
      { time: base, side: "buy", amountSol: 0.02, amountMulo: 1_000_000 },
      { time: base + 30_000, side: "sell", amountSol: 0.03, amountMulo: 2_000_000 },
      { time: base + 90_000, side: "buy", amountSol: 0.05, amountMulo: 1_500_000 },
    ];
    const candles = buildCandlesFromSwaps(swaps, 60);

    expect(candles).toHaveLength(2);

    const first = candles[0];
    const second = candles[1];

    expect(first.buys).toBe(1);
    expect(first.sells).toBe(1);
    expect(first.open).toBeCloseTo(0.02 / 1_000_000, 14);
    expect(first.close).toBeCloseTo(0.03 / 2_000_000, 14);
    expect(first.high).toBeCloseTo(0.02 / 1_000_000, 14);
    expect(first.low).toBeCloseTo(0.03 / 2_000_000, 14);
    expect(first.volume).toBeCloseTo(0.05, 10);

    expect(second.buys).toBe(1);
    expect(second.sells).toBe(0);
    expect(second.time - first.time).toBe(60_000);
  });
});

describe("parseSwapFromTransaction", () => {
  const PUMP = `Program 6EF8rrecthR5Dkzon8Nwu78hRvfCKubJ14M5uBEwF6P invoke [1]`;
  const CURVE = "BPbS4oFJEBP4kT3JrZWbQyJu3EgfQ7TpcRFsm4PsruuW";
  const TRADER = "CjuMwbNp1fR2MKLiSFA1PqJJfYN6My3BkDHaj8zQLQKn";
  const MINT = "CrW8SUAiL7hvCTkKL4esWyTE5XiqANZZo5sW3GXQpump";

  function key(addr: string) {
    return { toBase58: () => addr };
  }

  function makeTx(overrides: Partial<PumpfunTransaction>): PumpfunTransaction {
    const tx: PumpfunTransaction = {
      blockTime: 1_790_081_360,
      meta: {
        err: null,
        preBalances: [],
        postBalances: [],
        preTokenBalances: [],
        postTokenBalances: [],
        logMessages: [PUMP, "Program log: Instruction: BuyExactQuoteInV2"],
      },
      transaction: {
        message: {},
      },
      ...overrides,
    };
    return tx;
  }

  it("prices a Jupiter-routed buy from the curve, not the rebated trader", () => {
    // Real shape of a RouteV2 buy: the trader's SOL wallet *gains* ~0.0003 SOL
    // (priority-fee rebate) while the curve takes in SOL. Pricing from the
    // trader understated the fill ~8x and painted a false wick.
    //
    // The curve receives TWO transfers: the 2,267,060-lamport quote and a
    // 132,080-lamport leftover tip from Jupiter's exact-quote-in path. Only
    // the largest single flow is the fill; netting them overstates by ~5.8%.
    const tx = makeTx({
      meta: {
        err: null,
        blockTime: 1_790_081_360,
        preBalances: [5_000_000_000, 1_000_000],
        postBalances: [5_000_306_025, 3_399_140],
        preTokenBalances: [
          { accountIndex: 2, mint: MINT, owner: CURVE, uiTokenAmount: { amount: "100000000000", decimals: 6 } },
        ],
        postTokenBalances: [
          { accountIndex: 1, mint: MINT, owner: TRADER, uiTokenAmount: { amount: "80596383452", decimals: 6 } },
          { accountIndex: 2, mint: MINT, owner: CURVE, uiTokenAmount: { amount: "19403616548", decimals: 6 } },
        ],
        logMessages: [PUMP, "Program log: Instruction: BuyExactQuoteInV2"],
        innerInstructions: [
          {
            instructions: [
              {
                programId: "11111111111111111111111111111111",
                parsed: {
                  type: "transfer",
                  info: { destination: CURVE, source: TRADER, lamports: 132080 },
                },
              },
              {
                programId: "11111111111111111111111111111111",
                parsed: {
                  type: "transfer",
                  info: { destination: CURVE, source: TRADER, lamports: 2267060 },
                },
              },
            ],
          },
        ],
      },
      transaction: {
        message: {
          staticAccountKeys: [key(TRADER), key(CURVE)],
        },
      },
    });

    const swap = parseSwapFromTransaction(tx, CURVE, null);

    expect(swap).not.toBeNull();
    expect(swap!.side).toBe("buy");
    expect(swap!.amountSol).toBeCloseTo(0.00226706, 8);
    expect(swap!.amountMulo).toBeCloseTo(80596.38, 2);
    expect(swap!.time).toBe(1_790_081_360 * 1000);
  });

  it("falls back to the net curve delta when no transfers are present", () => {
    const tx = makeTx({
      meta: {
        err: null,
        blockTime: 1_790_081_360,
        preBalances: [5_000_000_000, 1_000_000],
        postBalances: [5_000_306_025, 3_399_140],
        preTokenBalances: [
          { accountIndex: 2, mint: MINT, owner: CURVE, uiTokenAmount: { amount: "100000000000", decimals: 6 } },
        ],
        postTokenBalances: [
          { accountIndex: 1, mint: MINT, owner: TRADER, uiTokenAmount: { amount: "80596383452", decimals: 6 } },
          { accountIndex: 2, mint: MINT, owner: CURVE, uiTokenAmount: { amount: "19403616548", decimals: 6 } },
        ],
        logMessages: [PUMP, "Program log: Instruction: BuyExactQuoteInV2"],
      },
      transaction: {
        message: {
          staticAccountKeys: [key(TRADER), key(CURVE)],
        },
      },
    });

    const swap = parseSwapFromTransaction(tx, CURVE, null);
    expect(swap).not.toBeNull();
    expect(swap!.amountSol).toBeCloseTo(0.00239914, 8);
  });

  it("marks a curve token inflow as a sell", () => {
    const tx = makeTx({
      meta: {
        err: null,
        blockTime: 1_789_208_645,
        preBalances: [0, 3_001_000],
        postBalances: [0, 191_141],
        preTokenBalances: [
          { accountIndex: 1, mint: MINT, owner: CURVE, uiTokenAmount: { amount: "1000000000000", decimals: 6 } },
        ],
        postTokenBalances: [
          { accountIndex: 1, mint: MINT, owner: CURVE, uiTokenAmount: { amount: "1100000000000", decimals: 6 } },
        ],
        logMessages: [PUMP, "Program log: Instruction: Sell"],
      },
      transaction: {
        message: { staticAccountKeys: [key(TRADER), key(CURVE)] },
      },
    });

    const swap = parseSwapFromTransaction(tx, CURVE, null);

    expect(swap).not.toBeNull();
    expect(swap!.side).toBe("sell");
    expect(swap!.amountSol).toBeCloseTo(0.002809859, 8);
    expect(swap!.amountMulo).toBeCloseTo(100000, 0);
  });

  it("skips the CreateV2 launch transaction (mint-to-curve, not a trade)", () => {
    const tx = makeTx({
      meta: {
        err: null,
        blockTime: 1_789_061_341,
        preBalances: [],
        postBalances: [],
        preTokenBalances: [],
        postTokenBalances: [
          { accountIndex: 3, mint: MINT, owner: CURVE, uiTokenAmount: { amount: "999646865270000", decimals: 6 } },
        ],
        logMessages: [PUMP, "Program log: Instruction: CreateV2", "Program log: Instruction: MintTo"],
      },
      transaction: { message: { staticAccountKeys: [key(TRADER), key(CURVE)] } },
    });

    expect(parseSwapFromTransaction(tx, CURVE, null)).toBeNull();
  });

  it("skips failed and non-pump transactions", () => {
    const failed = makeTx({ meta: { ...makeTx({}).meta!, err: { InstructionError: [0, {}] } } });
    expect(parseSwapFromTransaction(failed, CURVE, null)).toBeNull();

    const notPump = makeTx({
      meta: {
        err: null,
        blockTime: 1,
        preBalances: [],
        postBalances: [],
        preTokenBalances: [],
        postTokenBalances: [],
        logMessages: ["Program Abc invoke [1]"],
      },
    });
    expect(parseSwapFromTransaction(notPump, CURVE, null)).toBeNull();

    expect(parseSwapFromTransaction(null, CURVE, null)).toBeNull();
  });

  it("skips a transaction that does not touch the curve at all", () => {
    const tx = makeTx({
      transaction: { message: { staticAccountKeys: [key(TRADER)] } },
    });
    expect(parseSwapFromTransaction(tx, CURVE, null)).toBeNull();
  });
});