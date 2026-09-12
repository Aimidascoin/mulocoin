import { describe, it, expect } from "vitest";
import {
  buildTradePreview,
  estimateOutput,
  validateSlippage,
  validateTradingIntegration,
} from "@/lib/trading";
import { MULOCOIN } from "@/lib/mulocoin";
import type { TradingIntegrationConfig } from "@/types";

const UNCONFIGURED: TradingIntegrationConfig = {
  configured: false,
  provider: "pumpfun",
  programId: "",
  partnerAddress: "",
  partnerFeeRatio: 0,
  feesEnabled: false,
};

const CONFIGURED: TradingIntegrationConfig = {
  configured: true,
  provider: "pumpfun",
  programId: "6EF8rrecthR5Dkzon8Nwu78hRvfCKubJ14M5uBEwF6P",
  partnerAddress: "7GtSarEHjTJ6RC7L2bYfkNr5SXMBy98Kp7fr971apEPG",
  partnerFeeRatio: 0,
  feesEnabled: false,
};

describe("slippage validation", () => {
  it("accepts the default 2% slippage", () => {
    expect(validateSlippage(MULOCOIN.defaultSlippage)).toBeNull();
    expect(MULOCOIN.defaultSlippage).toBe(0.02);
  });

  it("accepts a range of sane values", () => {
    expect(validateSlippage(0.001)).toBeNull();
    expect(validateSlippage(0.01)).toBeNull();
    expect(validateSlippage(0.5)).toBeNull();
  });

  it("rejects zero, negative and non-finite slippage", () => {
    expect(validateSlippage(0)).not.toBeNull();
    expect(validateSlippage(-0.01)).not.toBeNull();
    expect(validateSlippage(Number.NaN)).not.toBeNull();
  });

  it("refuses slippage over 50%", () => {
    expect(validateSlippage(0.501)).not.toBeNull();
    expect(validateSlippage(0.51)).not.toBeNull();
  });
});

describe("output estimate", () => {
  it("buys MULO = SOL spent / SOL price", () => {
    expect(estimateOutput({ side: "buy", amount: 1, priceSol: 0.00112 })).toBeCloseTo(892.857143, 3);
  });

  it("sells SOL = MULO amount * SOL price", () => {
    expect(estimateOutput({ side: "sell", amount: 1000, priceSol: 0.00112 })).toBeCloseTo(1.12, 6);
  });

  it("returns null without a valid price or amount", () => {
    expect(estimateOutput({ side: "buy", amount: 1, priceSol: null })).toBeNull();
    expect(estimateOutput({ side: "buy", amount: 0, priceSol: 0.001 })).toBeNull();
  });
});

describe("trading integration gate", () => {
  it("is disabled when the integration is not configured", () => {
    expect(validateTradingIntegration(UNCONFIGURED).ok).toBe(false);
  });

  it("is enabled when the pump.fun integration is configured", () => {
    expect(validateTradingIntegration(CONFIGURED).ok).toBe(true);
  });

  it("allows a feasible preview when configured", () => {
    const preview = buildTradePreview({
      side: "buy",
      amount: 5,
      slippage: MULOCOIN.defaultSlippage,
      priceSol: 0.00112,
      config: CONFIGURED,
    });
    expect(preview.feasible).toBe(true);
    expect(preview.reason).toBeUndefined();
  });

  it("blocks preview when the integration is unconfigured", () => {
    const preview = buildTradePreview({
      side: "buy",
      amount: 5,
      slippage: MULOCOIN.defaultSlippage,
      priceSol: 0.00112,
      config: UNCONFIGURED,
    });
    expect(preview.feasible).toBe(false);
    expect(preview.reason).toBeTruthy();
  });
});