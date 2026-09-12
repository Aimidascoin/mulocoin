import type { TradingIntegrationConfig } from "@/types";
import { MULOCOIN } from "@/lib/mulocoin";

export interface TradePreview {
  side: "buy" | "sell";
  amountIn: number;
  estimatedOut: number | null;
  slippage: number;
  network: string;
  networkFee: string;
  feasible: boolean;
  reason?: string;
}

export const AMPLITUDE_BASE = MULOCOIN.decimals;

export function validateSlippage(slippage: number): string | null {
  if (!Number.isFinite(slippage) || slippage <= 0) {
    return "Slippage must be greater than 0.";
  }
  if (slippage > 0.5) {
    return "Slippage exceeds 50% — refusing.";
  }
  return null;
}

export function validateTradingIntegration(config: TradingIntegrationConfig): {
  ok: boolean;
  reason?: string;
} {
  if (!config.configured) {
    return {
      ok: false,
      reason:
        "Trading is not available yet: the trading integration is not configured.",
    };
  }
  if (config.provider !== "pumpfun") {
    return {
      ok: false,
      reason:
        "Trading is not available yet: the trading provider is not verified for mainnet.",
    };
  }
  return { ok: true };
}

export function estimateOutput(opts: {
  side: "buy" | "sell";
  amount: number;
  priceSol: number | null;
}): number | null {
  const { side, amount, priceSol } = opts;
  if (!priceSol || priceSol <= 0 || !amount || amount <= 0) return null;
  if (side === "buy") {
    return amount / priceSol;
  }
  return amount * priceSol;
}

export function buildTradePreview(opts: {
  side: "buy" | "sell";
  amount: number;
  slippage: number;
  priceSol: number | null;
  config: TradingIntegrationConfig;
}): TradePreview {
  const { side, amount, slippage, priceSol } = opts;

  const integration = validateTradingIntegration(opts.config);
  if (!integration.ok) {
    return {
      side,
      amountIn: amount,
      estimatedOut: null,
      slippage,
      network: "Solana Mainnet Beta",
      networkFee: "~0.000005 SOL",
      feasible: false,
      reason: integration.reason,
    };
  }

  const slippageError = validateSlippage(slippage);
  if (slippageError) {
    return {
      side,
      amountIn: amount,
      estimatedOut: null,
      slippage,
      network: "Solana Mainnet Beta",
      networkFee: "~0.000005 SOL",
      feasible: false,
      reason: slippageError,
    };
  }

  const estimatedOut = estimateOutput({
    side,
    amount,
    priceSol,
  });

  return {
    side,
    amountIn: amount,
    estimatedOut,
    slippage,
    network: "Solana Mainnet Beta",
    networkFee: "~0.000005 SOL",
    feasible: true,
    reason:
      estimatedOut === null
        ? "Awaiting a verified market price before estimating output."
        : undefined,
  };
}