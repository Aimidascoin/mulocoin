import { PublicKey } from "@solana/web3.js";
import { assertServerOnly } from "@/lib/server-safe";
import type {
  TokenMarket,
  PreparedTrade,
  ProviderHealth,
  ProviderVerification,
  QuoteResult,
  TradingProvider,
} from "@/lib/trading/types";
import { QUOTE_TTL_MS } from "@/lib/trading/config";
import { verifyRpcNetwork } from "@/lib/trading/network";
import { validateSlippage } from "@/lib/trading";
import { MULO_MINT } from "@/lib/constants";
import { MULOCOIN } from "@/lib/mulocoin";
import {
  buildPumpFunMarket,
  isMarketActive,
  quoteFromCurve,
  readBondingCurve,
  slippageToPercent,
} from "@/lib/trading/pumpfun/curve";
import {
  GatewayError,
  requestUnsignedTrade,
} from "@/lib/trading/pumpfun/gateway";
import { PUMP_FUN_PROGRAM_ID_STRING } from "@/lib/trading/pumpfun/constants";
import { getPumpFunConfig } from "@/lib/pumpfun-config";
import { getServerConnection } from "@/services/solana/server";

assertServerOnly();

function unsupportedQuote(side: "buy" | "sell", amount: number, reason: string): QuoteResult {
  return {
    status: "error",
    side,
    amountIn: amount,
    expectedOut: null,
    priceImpactPct: null,
    feeSol: null,
    feePct: feeRatio(),
    minimumOut: null,
    effectivePriceSol: null,
    quoteTimestamp: null,
    expiry: null,
    source: "none",
    reason,
  };
}

function feeRatio(): number {
  return getPumpFunConfig().partnerFeeRatio;
}

export class PumpFunProvider implements TradingProvider {
  async getHealth(): Promise<ProviderHealth> {
    const rpc = await verifyRpcNetwork();
    if (!rpc.connected) {
      return {
        status: "unreachable",
        version: null,
        network: null,
        programId: PUMP_FUN_PROGRAM_ID_STRING,
        checkedAt: null,
        error: rpc.error ?? "Solana RPC unreachable.",
      };
    }
    if (!rpc.verified) {
      return {
        status: "error",
        version: "pumpfun-v2",
        network: "unknown",
        programId: PUMP_FUN_PROGRAM_ID_STRING,
        checkedAt: Date.now(),
        error: "Solana RPC did not verify mainnet.",
      };
    }
    const curve = await readBondingCurve(
      getServerConnection(),
      new PublicKey(MULO_MINT)
    );
    if (!curve.state) {
      return {
        status: "error",
        version: "pumpfun-v2",
        network: "mainnet",
        programId: PUMP_FUN_PROGRAM_ID_STRING,
        checkedAt: Date.now(),
        error: curve.error ?? "MULO bonding curve not found on mainnet.",
      };
    }
    return {
      status: "ok",
      version: "pumpfun-v2",
      network: "mainnet",
      programId: PUMP_FUN_PROGRAM_ID_STRING,
      checkedAt: Date.now(),
    };
  }

  async getMarkets(): Promise<TokenMarket[]> {
    const market = await this.getMarket(MULO_MINT);
    return market ? [market] : [];
  }

  private async readMarket(): Promise<TokenMarket | null> {
    try {
      const curve = await readBondingCurve(
        getServerConnection(),
        new PublicKey(MULO_MINT)
      );
      if (!curve.state) return null;
      return buildPumpFunMarket(
        curve.state,
        MULO_MINT,
        curve.bondingCurve
      );
    } catch {
      return null;
    }
  }

  async getMarket(mint: string): Promise<TokenMarket | null> {
    if (mint !== MULO_MINT) return null;
    return this.readMarket();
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
      return unsupportedQuote(side, amount, "Unsupported mint.");
    }
    const slippageError = validateSlippage(slippage);
    if (slippageError) {
      return unsupportedQuote(side, amount, slippageError);
    }
    if (!(amount > 0)) {
      return unsupportedQuote(side, amount, "Amount must be greater than zero.");
    }

    const market = await this.readMarket();
    if (!market) {
      return {
        status: "unavailable",
        side,
        amountIn: amount,
        expectedOut: null,
        priceImpactPct: null,
        feeSol: null,
        feePct: feeRatio(),
        minimumOut: null,
        effectivePriceSol: null,
        quoteTimestamp: null,
        expiry: null,
        source: "none",
        reason:
          "MULO bonding curve was not found on mainnet ??? there is no live price to quote against.",
      };
    }
    if (!isMarketActive(market)) {
      return {
        status: "unavailable",
        side,
        amountIn: amount,
        expectedOut: null,
        priceImpactPct: null,
        feeSol: null,
        feePct: feeRatio(),
        minimumOut: null,
        effectivePriceSol: null,
        quoteTimestamp: null,
        expiry: null,
        source: "none",
        reason: "MULO curve reserves are empty ??? no price available.",
      };
    }

    const protocolFee = MULOCOIN.tradingFeePct;
    const curveAmount = side === "buy" ? amount * (1 - protocolFee) : amount;
    const priced = quoteFromCurve(side, curveAmount, market);
    if (!priced) {
      return {
        status: "unavailable",
        side,
        amountIn: amount,
        expectedOut: null,
        priceImpactPct: null,
        feeSol: null,
        feePct: feeRatio(),
        minimumOut: null,
        effectivePriceSol: null,
        quoteTimestamp: null,
        expiry: null,
        source: "none",
        reason: "Quote could not be constructed from verified curve reserves.",
      };
    }

    const ratio = feeRatio();
    // Net-of-fees quote, verified 2026-12-15 against gateway-built unsigned
    // transactions: the program fee is deducted inside the curve amount/
    // output, and the partner fee is a separate on-top SOL transfer (buy:
    // tokens unaffected; sell: paid from proceeds). expectedOut is the
    // amount the user actually receives; feeSol reports the partner part.
    let expectedOut: number;
    let minimumOut: number;
    let feeAmount: number;
    if (side === "buy") {
      expectedOut = priced.expectedOut;
      minimumOut = expectedOut * (1 - slippage);
      feeAmount = amount * ratio;
    } else {
      const partnerFee = priced.expectedOut * ratio;
      expectedOut = Math.max(
        0,
        priced.expectedOut * (1 - protocolFee) - partnerFee
      );
      minimumOut = Math.max(
        0,
        priced.expectedOut * (1 - protocolFee) * (1 - slippage) - partnerFee
      );
      feeAmount = partnerFee;
    }
    const now = Date.now();

    return {
      status: "ready",
      side,
      amountIn: amount,
      expectedOut,
      priceImpactPct: priced.priceImpactPct,
      feeSol: feeAmount,
      feePct: ratio,
      minimumOut,
      effectivePriceSol: expectedOut > 0 ? amount / expectedOut : null,
      quoteTimestamp: now,
      expiry: now + QUOTE_TTL_MS,
      source: "pumpfun",
    };
  }

  async prepareTrade(input: {
    side: "buy" | "sell";
    amount: number;
    mint: string;
    slippage: number;
    wallet: string;
    quote: QuoteResult;
  }): Promise<PreparedTrade> {
    if (input.mint !== MULO_MINT) {
      return {
        status: "error",
        serializedTxBase64: null,
        programIds: [],
        quoteExpiry: null,
        network: null,
        reason: "Unsupported mint.",
      };
    }
    if (input.quote.status !== "ready" || !input.quote.expiry) {
      return {
        status: "unavailable",
        serializedTxBase64: null,
        programIds: [],
        quoteExpiry: null,
        network: null,
        reason: "A fresh, verified quote is required before preparing a transaction.",
      };
    }
    if (input.quote.expiry < Date.now()) {
      return {
        status: "unavailable",
        serializedTxBase64: null,
        programIds: [],
        quoteExpiry: input.quote.expiry,
        network: null,
        reason: "Quote expired. Request a new quote.",
      };
    }

    const networkCheck = await verifyRpcNetwork();
    if (!networkCheck.connected || !networkCheck.verified) {
      return {
        status: "unavailable",
        serializedTxBase64: null,
        programIds: [],
        quoteExpiry: input.quote.expiry,
        network: "unknown",
        reason:
          "Trading temporarily unavailable: the RPC could not verify a mainnet environment.",
      };
    }

    const market = await this.readMarket();
    if (!market) {
      return {
        status: "unavailable",
        serializedTxBase64: null,
        programIds: [],
        quoteExpiry: input.quote.expiry,
        network: "mainnet",
        reason: "MULO bonding curve was not found on mainnet.",
      };
    }
    if (!isMarketActive(market)) {
      return {
        status: "unavailable",
        serializedTxBase64: null,
        programIds: [],
        quoteExpiry: input.quote.expiry,
        network: "mainnet",
        reason: "MULO curve reserves are empty ??? trading is unavailable.",
      };
    }
    if (market.graduated) {
      return {
        status: "unavailable",
        serializedTxBase64: null,
        programIds: [],
        quoteExpiry: input.quote.expiry,
        network: "mainnet",
        reason:
          "MULO has graduated off the bonding curve; trading via the classic curve is disabled.",
      };
    }

    try {
      new PublicKey(input.wallet);
    } catch {
      return {
        status: "error",
        serializedTxBase64: null,
        programIds: [],
        quoteExpiry: input.quote.expiry,
        network: "mainnet",
        reason: "Invalid wallet address.",
      };
    }

    const config = getPumpFunConfig();

    try {
      const prepared = await requestUnsignedTrade({
        publicKey: input.wallet,
        action: input.side,
        mint: MULO_MINT,
        amount: input.amount < 1e-9 ? 0 : input.amount,
        denominatedInQuote: input.side === "buy" ? "true" : "false",
        slippage: slippageToPercent(input.slippage),
        ...(config.priorityFee > 0 ? { priorityFee: config.priorityFee } : {}),
        ...(config.feesEnabled && config.partnerFeeRatio > 0
          ? {
              partnerAddress: config.partnerAddress,
              partnerFeeRatio: config.partnerFeeRatio,
            }
          : {}),
      });
      return {
        status: "ready",
        serializedTxBase64: prepared.serializedTxBase64,
        programIds: prepared.programIds,
        quoteExpiry: input.quote.expiry,
        network: "mainnet-beta",
      };
    } catch (err) {
      return {
        status: "unavailable",
        serializedTxBase64: null,
        programIds: [],
        quoteExpiry: input.quote.expiry,
        network: "mainnet-beta",
        reason:
          err instanceof GatewayError
            ? err.message
            : "Trading gateway could not prepare the transaction.",
      };
    }
  }
}

export async function buildProviderVerification(): Promise<ProviderVerification> {
  const rpc = await verifyRpcNetwork();
  const curve = await readBondingCurve(getServerConnection(), new PublicKey(MULO_MINT));
  const market = curve.state
    ? buildPumpFunMarket(curve.state, MULO_MINT, curve.bondingCurve)
    : null;

  return {
    rpcConnected: rpc.connected,
    rpcNetworkVerified: rpc.verified,
    providerReachable: curve.state !== null,
    providerNetwork: rpc.verified ? "mainnet" : rpc.connected ? "unknown" : null,
    providerProgramId: PUMP_FUN_PROGRAM_ID_STRING,
    providerVersion: "pumpfun-v2",
    networkMatch: Boolean(
      rpc.verified && curve.state !== null && curve.ownerMatches
    ),
    programVerified: curve.ownerMatches,
    marketExists: Boolean(curve.state && curve.ownerMatches),
    marketActive: Boolean(market && isMarketActive(market)),
    market,
  };
}

export function tradingEnabled(verification: ProviderVerification): boolean {
  return (
    verification.rpcConnected &&
    verification.rpcNetworkVerified &&
    verification.providerReachable &&
    verification.networkMatch &&
    verification.programVerified &&
    verification.marketExists &&
    verification.marketActive
  );
}
