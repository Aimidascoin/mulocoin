import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { JupiterUltraProvider } from "@/lib/trading/jupiter/provider";
import { invalidateJupiterUltraConfig } from "@/lib/jup-ultra-config";
import { MULO_MINT } from "@/lib/constants";

const ORIGINAL_ENV = process.env;
const REFERRAL_OK = "3dzdba61RMTXyjLmSHuwk3BNTVZxinEhpjzUiimHyp5X";
const WSOL_MINT = "So11111111111111111111111111111111111111112";

function setEnv(partial: Record<string, string | undefined>): void {
  process.env = { ...ORIGINAL_ENV };
  for (const [key, value] of Object.entries(partial)) {
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
  invalidateJupiterUltraConfig();
}

function readyConfig(): void {
  setEnv({
    JUPITER_ULTRA_ENABLED: "1",
    JUPITER_ULTRA_API_KEY: "jup_test_key_abc",
    JUPITER_ULTRA_REFERRAL_ACCOUNT: REFERRAL_OK,
    JUPITER_ULTRA_REFERRAL_FEE_BPS: "100",
  });
}

function mockJupiterQuote(
  outAmount: string,
  opts?: { priceImpact?: string; otherAmountThreshold?: string }
): void {
  const url = "https://quote-api.jup.ag/v6/quote";
  vi.spyOn(globalThis, "fetch").mockImplementation(
    async (input: RequestInfo | URL) => {
      const raw = typeof input === "string" ? input : String(input);
      if (typeof raw === "string" && raw.startsWith(url)) {
        return new Response(
          JSON.stringify({
            inAmount: "100000000",
            outAmount,
            otherAmountThreshold:
              opts?.otherAmountThreshold ?? outAmount,
            priceImpactPct: opts?.priceImpact ?? "0",
            routePlan: [{ swapInfo: { a: 1 }, percent: 100 }],
          }),
          { status: 200 }
        );
      }
      // probeUltraReachable uses /fees endpoint
      if (raw.includes("/fees")) {
        return new Response("[]", { status: 200 });
      }
      return new Response("Not found", { status: 404 });
    }
  );
}

describe("JupiterUltraProvider", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  afterEach(() => {
    process.env = ORIGINAL_ENV;
    invalidateJupiterUltraConfig();
  });

  it("is inert by default (routing not enabled)", async () => {
    setEnv({});
    const provider = new JupiterUltraProvider();
    const health = await provider.getHealth();
    expect(health.status).toBe("error");
    expect(health.error).toContain("not enabled");
  });

  it("cannot quote until configured", async () => {
    setEnv({ JUPITER_ULTRA_ENABLED: "1" });
    const provider = new JupiterUltraProvider();
    const quote = await provider.getQuote({
      side: "buy",
      amount: 0.1,
      mint: MULO_MINT,
      slippage: 0.005,
    });
    expect(quote.status).toBe("unavailable");
    expect(quote.reason).toMatch(/API key/);
  });

  it("returns real quote numbers on a config-ready path", async () => {
    readyConfig();
    // Buy 0.1 SOL → 356250 MULO
    mockJupiterQuote("356250000000", {
      priceImpact: "1.2",
      otherAmountThreshold: "352687500000",
    });

    const provider = new JupiterUltraProvider();
    const quote = await provider.getQuote({
      side: "buy",
      amount: 0.1,
      mint: MULO_MINT,
      slippage: 0.01,
    });

    expect(quote.status).toBe("ready");
    expect(quote.expectedOut).toBe(356250);
    expect(quote.minimumOut).toBeCloseTo(352687.5, 1);
    expect(quote.source).toBe("jupiter");
    expect(quote.priceImpactPct).toBeCloseTo(1.2, 1);
    expect(quote.feePct).toBeCloseTo(1);
    // price per MULO = SOL / MULO = 0.1 / 356250
    expect(quote.effectivePriceSol).toBeCloseTo(
      0.1 / 356250,
      10
    );
    expect(quote.expiry).toBeGreaterThan(Date.now());
  });

  it("returns unavailable when Jupiter has no route", async () => {
    readyConfig();
    vi.spyOn(globalThis, "fetch").mockImplementation(
      async (input: RequestInfo | URL) => {
const raw = typeof input === "string" ? input : String(input);
        if (raw.includes("/quote")) {
          return new Response(
            JSON.stringify({ error: "No route found" }),
            { status: 400 }
          );
        }
        return new Response("[]", { status: 200 });
      }
    );

    const provider = new JupiterUltraProvider();
    const quote = await provider.getQuote({
      side: "buy",
      amount: 0.1,
      mint: MULO_MINT,
      slippage: 0.01,
    });

    expect(quote.status).toBe("unavailable");
    expect(quote.source).toBe("none");
    expect(quote.expectedOut).toBeNull();
    expect(quote.reason).toMatch(/no route|HTTP/i);
  });

  it("handles sell direction correctly (MULO → SOL)", async () => {
    readyConfig();
    // Sell 100000 MULO → 0.03 SOL (in lamports = 30000000)
    mockJupiterQuote("30000000", {
      priceImpact: "0",
      otherAmountThreshold: "29850000",
    });

    const provider = new JupiterUltraProvider();
    const quote = await provider.getQuote({
      side: "sell",
      amount: 100000,
      mint: MULO_MINT,
      slippage: 0.005,
    });

    expect(quote.status).toBe("ready");
    expect(quote.expectedOut).toBeCloseTo(0.03, 10);
    expect(quote.minimumOut).toBeCloseTo(0.02985, 6);
    // effectivePriceSol for sell = expectedOut / amount = 0.03 / 100000
    expect(quote.effectivePriceSol).toBeCloseTo(
      0.03 / 100000,
      10
    );
    expect(quote.source).toBe("jupiter");
  });

  it("rejects non-MULO mints", async () => {
    readyConfig();
    const provider = new JupiterUltraProvider();
    const quote = await provider.getQuote({
      side: "buy",
      amount: 0.1,
      mint: WSOL_MINT,
      slippage: 0.005,
    });
    expect(quote.status).toBe("unavailable");
    expect(quote.reason).toBe("Unsupported mint.");
  });

  it("does not prepare a transaction without a fresh ready quote", async () => {
    readyConfig();
    const provider = new JupiterUltraProvider();
    const prepared = await provider.prepareTrade({
      side: "buy",
      amount: 0.1,
      mint: MULO_MINT,
      slippage: 0.005,
      wallet: REFERRAL_OK,
      quote: {
        status: "unavailable",
        side: "buy",
        amountIn: 0.1,
        expectedOut: null,
        priceImpactPct: null,
        feeSol: null,
        feePct: 0,
        minimumOut: null,
        effectivePriceSol: null,
        quoteTimestamp: null,
        expiry: null,
        source: "none",
        reason: "no quote",
      },
    });
    expect(prepared.status).toBe("unavailable");
  });
});
