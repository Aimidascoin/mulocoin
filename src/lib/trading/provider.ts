import type {
  PreparedTrade,
  ProviderHealth,
  ProviderVerification,
  QuoteResult,
  TokenMarket,
  TradingProvider,
} from "@/lib/trading/types";
import { PumpFunProvider } from "@/lib/trading/pumpfun/provider";

export { buildProviderVerification, tradingEnabled } from "@/lib/trading/pumpfun/provider";

let instance: TradingProvider | null = null;

export function getTradingProvider(): TradingProvider {
  if (!instance) {
    instance = new PumpFunProvider();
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