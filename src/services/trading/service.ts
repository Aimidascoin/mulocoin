import type { TradingIntegrationConfig } from "@/types";
import { sharedGet } from "@/lib/http/shared-get";

export interface TradingIntegrationStatus {
  configured: boolean;
  config: TradingIntegrationConfig;
  error?: string;
}

const EMPTY: TradingIntegrationConfig = {
  configured: false,
  provider: "pumpfun",
  programId: "",
  partnerAddress: "",
  partnerFeeRatio: 0,
  feesEnabled: false,
};

export async function fetchTradingConfig(): Promise<TradingIntegrationStatus> {
  try {
    const res = await sharedGet("/api/trading/config");
    const json = (await res.json().catch(() => null)) as {
      success?: boolean;
      data?: TradingIntegrationConfig;
    } | null;
    if (json?.success && json?.data) {
      return { configured: json.data.configured, config: json.data };
    }
    return { configured: false, config: EMPTY };
  } catch (err) {
    console.error("Trading integration status error:", err);
    return {
      configured: false,
      config: EMPTY,
      error: "Trading integration status unavailable.",
    };
  }
}