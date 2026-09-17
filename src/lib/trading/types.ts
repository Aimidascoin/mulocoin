export interface ProviderHealth {
  status: "ok" | "error" | "unreachable";
  version: string | null;
  network: string | null;
  programId: string | null;
  checkedAt: number | null;
  error?: string;
}

export interface TokenMarket {
  marketId: string;
  name: string;
  baseSymbol: string;
  quoteSymbol: string;
  baseMint: string;
  bondingCurveAddress: string | null;
  creator: string | null;
  decimals: number;
  price: number;
  priceSOL: number;
  virtualSolReserves: number;
  virtualTokenReserves: number;
  realSolReserves: number;
  realTokenReserves: number;
  graduated: boolean;
  progress: number;
  imageUrl: string | null;
  createdAt: number | null;
}

export interface QuoteResult {
  status: "ready" | "unavailable" | "error";
  side: "buy" | "sell";
  amountIn: number;
  expectedOut: number | null;
  priceImpactPct: number | null;
  feeSol: number | null;
  feePct: number;
  minimumOut: number | null;
  effectivePriceSol: number | null;
  quoteTimestamp: number | null;
  expiry: number | null;
  source: "pumpfun" | "jupiter" | "none";
  reason?: string;
}

export interface PreparedTrade {
  status: "ready" | "unavailable" | "error";
  serializedTxBase64: string | null;
  programIds: string[];
  quoteExpiry: number | null;
  network: string | null;
  reason?: string;
}

export interface ProviderVerification {
  rpcConnected: boolean;
  rpcNetworkVerified: boolean;
  providerReachable: boolean;
  providerNetwork: string | null;
  providerProgramId: string | null;
  providerVersion: string | null;
  networkMatch: boolean;
  programVerified: boolean;
  marketExists: boolean;
  marketActive: boolean;
  market: TokenMarket | null;
}

export interface TradingProvider {
  getHealth(): Promise<ProviderHealth>;
  getMarkets(): Promise<TokenMarket[]>;
  getMarket(mint: string): Promise<TokenMarket | null>;
  getQuote(input: {
    side: "buy" | "sell";
    amount: number;
    mint: string;
    slippage: number;
    wallet?: string;
  }): Promise<QuoteResult>;
  prepareTrade(input: {
    side: "buy" | "sell";
    amount: number;
    mint: string;
    slippage: number;
    wallet: string;
    quote: QuoteResult;
  }): Promise<PreparedTrade>;
}
