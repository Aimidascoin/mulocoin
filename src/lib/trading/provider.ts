import { PublicKey } from "@solana/web3.js";
import type {
  PreparedTrade,
  ProviderHealth,
  ProviderVerification,
  QuoteResult,
  TokenMarket,
  TradingProvider,
} from "@/lib/trading/types";
import { PumpFunProvider } from "@/lib/trading/pumpfun/provider";
import { JupiterUltraProvider } from "@/lib/trading/jupiter/provider";
import { readBondingCurve, buildPumpFunMarket } from "@/lib/trading/pumpfun/curve";
import { getServerConnection } from "@/services/solana/server";
import { MULO_MINT } from "@/lib/constants";

export { buildProviderVerification, tradingEnabled } from "@/lib/trading/pumpfun/provider";

const GRADUATION_CHECK_TTL_MS = 15_000;

class GraduatedRouter implements TradingProvider {
  private pumpfun = new PumpFunProvider();
  private ultra = new JupiterUltraProvider();
  private lastCheckAt = 0;
  private lastGraduated: boolean | null = null;

  private async graduated(
    force = false
  ): Promise<{ graduated: boolean; unknown: boolean }> {
    const now = Date.now();
    if (!force && this.lastGraduated !== null && now - this.lastCheckAt < GRADUATION_CHECK_TTL_MS) {
      return {
        graduated: this.lastGraduated,
        unknown: false,
      };
    }

    try {
      const curve = await readBondingCurve(
        getServerConnection(),
        new PublicKey(MULO_MINT)
      );
      const graduated = !curve.state || curve.state.complete;
      this.lastCheckAt = now;
      this.lastGraduated = graduated;
      return { graduated, unknown: false };
    } catch {
      return { graduated: false, unknown: true };
    }
  }

  private async route(force = false): Promise<TradingProvider> {
    const { graduated, unknown } = await this.graduated(force);
    if (unknown) return this.pumpfun;
    return graduated ? this.ultra : this.pumpfun;
  }

  async getHealth(): Promise<ProviderHealth> {
    const { graduated, unknown } = await this.graduated();
    if (unknown) return this.pumpfun.getHealth();
    return graduated ? this.ultra.getHealth() : this.pumpfun.getHealth();
  }

  async getMarkets(): Promise<TokenMarket[]> {
    const market = await this.getMarket(MULO_MINT);
    return market ? [market] : [];
  }

  async getMarket(mint: string): Promise<TokenMarket | null> {
    if (mint !== MULO_MINT) return null;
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

  async getQuote(input: {
    side: "buy" | "sell";
    amount: number;
    mint: string;
    slippage: number;
    wallet?: string;
  }): Promise<QuoteResult> {
    const provider = await this.route();
    return provider.getQuote(input);
  }

  async prepareTrade(input: {
    side: "buy" | "sell";
    amount: number;
    mint: string;
    slippage: number;
    wallet: string;
    quote: QuoteResult;
  }): Promise<PreparedTrade> {
    const { graduated } = await this.graduated();
    const provider = graduated ? this.ultra : this.pumpfun;
    return provider.prepareTrade(input);
  }
}

let instance: TradingProvider | null = null;

export function getTradingProvider(): TradingProvider {
  if (!instance) {
    instance = new GraduatedRouter();
  }
  return instance;
}

export type { TradingProvider };
export type {
  PreparedTrade,
  ProviderHealth,
  ProviderVerification,
  QuoteResult,
  TokenMarket,
};