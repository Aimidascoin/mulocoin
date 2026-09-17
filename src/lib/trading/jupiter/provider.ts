import type {
  PreparedTrade,
  ProviderHealth,
  QuoteResult,
  TokenMarket,
  TradingProvider,
} from "@/lib/trading/types";
import { PublicKey } from "@solana/web3.js";
import { getJupiterUltraConfig } from "@/lib/jup-ultra-config";
import { MULOCOIN } from "@/lib/mulocoin";
import { MULO_MINT } from "@/lib/constants";
import {
  GatewayError,
  fetchJupiterQuote,
  probeUltraReachable,
  requestUltraOrder,
  WSOL_MINT,
} from "@/lib/trading/jupiter/gateway";
import { slippageToPercent } from "@/lib/trading/pumpfun/curve";
import { SOL_DECIMALS } from "@/lib/trading/pumpfun/constants";
import { QUOTE_TTL_MS } from "@/lib/trading/config";

export class JupiterUltraProvider implements TradingProvider {
  readonly version = "jupiter-ultra-v1";

  private gate(): { ready: boolean; reason?: string } {
    const config = getJupiterUltraConfig();
    if (!config.enabled) {
      return { ready: false, reason: "Jupiter Ultra routing is not enabled." };
    }
    if (!config.configured) {
      return {
        ready: false,
        reason: config.apiKeyMissing
          ? "Jupiter Ultra API key is not configured."
          : "Jupiter Ultra referral account is not configured.",
      };
    }
    return { ready: true };
  }

  private unsupportedQuote(
    side: "buy" | "sell",
    amount: number,
    reason: string
  ): QuoteResult {
    return {
      status: "unavailable",
      side,
      amountIn: amount,
      expectedOut: null,
      priceImpactPct: null,
      feeSol: null,
      feePct: 0,
      minimumOut: null,
      effectivePriceSol: null,
      quoteTimestamp: null,
      expiry: null,
      source: "none",
      reason,
    };
  }

  async getHealth(): Promise<ProviderHealth> {
    const gated = this.gate();
    if (!gated.ready) {
      return {
        status: "error",
        version: this.version,
        network: null,
        programId: null,
        checkedAt: Date.now(),
        error: gated.reason,
      };
    }
    const reachable = await probeUltraReachable();
    return {
      status: reachable ? "ok" : "unreachable",
      version: this.version,
      network: reachable ? "mainnet" : null,
      programId: null,
      checkedAt: Date.now(),
      error: reachable ? undefined : "Jupiter Ultra gateway unreachable.",
    };
  }

  async getMarkets(): Promise<TokenMarket[]> {
    return [];
  }

  async getMarket(): Promise<TokenMarket | null> {
    return null;
  }

  async getQuote(input: {
    side: "buy" | "sell";
    amount: number;
    mint: string;
    slippage: number;
    wallet?: string;
  }): Promise<QuoteResult> {
    const { side, amount, mint, slippage } = input;

    if (mint !== MULO_MINT) {
      return this.unsupportedQuote(side, amount, "Unsupported mint.");
    }
    if (!(amount > 0)) {
      return this.unsupportedQuote(side, amount, "Amount must be greater than zero.");
    }
    const gated = this.gate();
    if (!gated.ready) {
      return this.unsupportedQuote(side, amount, gated.reason ?? "Configuration missing.");
    }

    const config = getJupiterUltraConfig();
    const inputMint = side === "buy" ? WSOL_MINT : MULO_MINT;
    const outputMint = side === "buy" ? MULO_MINT : WSOL_MINT;
    const inputDecimals = side === "buy" ? 9 : MULOCOIN.decimals;
    const outputDecimals = side === "buy" ? MULOCOIN.decimals : 9;
    const amountRaw = Math.max(
      1,
      Math.round(amount * 10 ** inputDecimals)
    );

    try {
      const quote = await fetchJupiterQuote({
        inputMint,
        outputMint,
        amount: amountRaw,
        slippageBps: Math.max(
          1,
          Math.round(slippageToPercent(slippage) * 100)
        ),
      });

      const expectedOut = Number(quote.outAmount) / 10 ** outputDecimals;
      const minimumOut =
        Number(quote.otherAmountThreshold) / 10 ** outputDecimals;
      const priceImpactPct = Number(quote.priceImpactPct);

      return {
        status: "ready",
        side,
        amountIn: amount,
        expectedOut,
        priceImpactPct: Number.isFinite(priceImpactPct) ? priceImpactPct : null,
        feeSol: null,
        feePct: config.referralFeeBps / 100,
        minimumOut,
        effectivePriceSol:
          expectedOut > 0
            ? side === "buy"
              ? amount / expectedOut
              : expectedOut / amount
            : null,
        quoteTimestamp: Date.now(),
        expiry: Date.now() + QUOTE_TTL_MS,
        source: "jupiter",
      };
    } catch (err) {
      const reason =
        err instanceof GatewayError
          ? err.message
          : "Jupiter could not quote this swap right now.";
      return {
        status: "unavailable",
        side,
        amountIn: amount,
        expectedOut: null,
        priceImpactPct: null,
        feeSol: null,
        feePct: config.referralFeeBps / 100,
        minimumOut: null,
        effectivePriceSol: null,
        quoteTimestamp: null,
        expiry: null,
        source: "none",
        reason,
      };
    }
  }

  async prepareTrade(input: {
    side: "buy" | "sell";
    amount: number;
    mint: string;
    slippage: number;
    wallet: string;
    quote: QuoteResult;
  }): Promise<PreparedTrade> {
    const { side, amount, mint, slippage, wallet, quote } = input;

    if (mint !== MULO_MINT) {
      return {
        status: "error",
        serializedTxBase64: null,
        programIds: [],
        quoteExpiry: null,
        network: null,
        reason: "Unsupported mint.",
      };
    }
    const gated = this.gate();
    if (!gated.ready) {
      return {
        status: "unavailable",
        serializedTxBase64: null,
        programIds: [],
        quoteExpiry: null,
        network: null,
        reason: gated.reason ?? "Configuration missing.",
      };
    }
    if (quote.status !== "ready" || !quote.expiry) {
      return {
        status: "unavailable",
        serializedTxBase64: null,
        programIds: [],
        quoteExpiry: null,
        network: null,
        reason: "A fresh, verified quote is required before preparing a transaction.",
      };
    }
    if (quote.expiry < Date.now()) {
      return {
        status: "unavailable",
        serializedTxBase64: null,
        programIds: [],
        quoteExpiry: quote.expiry,
        network: null,
        reason: "Quote expired. Request a new quote.",
      };
    }
    try {
      new PublicKey(wallet);
    } catch {
      return {
        status: "error",
        serializedTxBase64: null,
        programIds: [],
        quoteExpiry: quote.expiry,
        network: "mainnet",
        reason: "Invalid wallet address.",
      };
    }

    const amountLamports =
      side === "buy"
        ? Math.max(1, Math.round(amount * 10 ** SOL_DECIMALS))
        : Math.max(1, Math.round(amount * 10 ** MULOCOIN.decimals));

    try {
      const prepared = await requestUltraOrder({
        inputMint: side === "buy" ? WSOL_MINT : MULO_MINT,
        outputMint: side === "buy" ? MULO_MINT : WSOL_MINT,
        amount: amountLamports,
        taker: wallet,
        slippageBps: Math.max(1, Math.round(slippageToPercent(slippage) * 100)),
      });
      return {
        status: "ready",
        serializedTxBase64: prepared.serializedTxBase64,
        programIds: prepared.programIds,
        quoteExpiry: quote.expiry,
        network: "mainnet-beta",
      };
    } catch (err) {
      return {
        status: "unavailable",
        serializedTxBase64: null,
        programIds: [],
        quoteExpiry: quote.expiry,
        network: "mainnet-beta",
        reason:
          err instanceof GatewayError
            ? err.message
            : "Jupiter Ultra gateway could not prepare the transaction.",
      };
    }
  }
}