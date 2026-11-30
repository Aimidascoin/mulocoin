"use client";

import { useEffect, useState } from "react";
import { GlassCard } from "@/components/ui/GlassCard";
import { formatNumber } from "@/lib/formatting";
import { sharedGet } from "@/lib/http/shared-get";

type ProviderId = "marinade" | "jito";

interface LiveProvider {
  id: ProviderId;
  name: string;
  tokenSymbol: string;
  rateSolPerToken: number | null;
  rewardFeePct: number;
  withdrawalFeePct: number;
  instantUnstakeFeeRangePct: [number, number];
  liquidity: "good" | "deepest";
  exitRoute: string;
  status: string;
}

interface CompareData {
  network: string;
  providers: LiveProvider[];
  unavailable: Array<{ id: ProviderId; error: string }>;
  lastUpdated: number;
  dataSource: string;
}

interface CompareResponse {
  success: boolean;
  error: string | null;
  data: CompareData | null;
}

function formatUtc(timestamp: number): string {
  return `${new Date(timestamp).toLocaleString("en-GB", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "UTC",
  })} UTC`;
}

/**
 * Read-only view of the same mainnet comparison API used by /staking. It shows
 * verified pool exchange rates and published provider settings only — no APY,
 * no simulated growth, and no placeholder numbers.
 */
export function LiveProviderData() {
  const [data, setData] = useState<CompareData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;

    async function load() {
      try {
        const response = await sharedGet("/api/liquid-staking/compare");
        if (!response.ok) throw new Error(`Request failed (${response.status}).`);
        const json = (await response.json()) as CompareResponse;
        if (!json.success || !json.data) {
          throw new Error(json.error ?? "Live data unavailable.");
        }
        if (active) {
          setData(json.data);
          setError(null);
        }
      } catch (err) {
        if (active) {
          setError(err instanceof Error ? err.message : "Live data unavailable.");
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    void load();
    return () => {
      active = false;
    };
  }, []);

  if (loading && !data) {
    return (
      <GlassCard className="text-xs muted-text">
        Reading live Solana mainnet stake-pool accounts…
      </GlassCard>
    );
  }

  if (error && !data) {
    return (
      <GlassCard className="space-y-1">
        <p className="text-xs text-rose-300">Live data is temporarily unavailable: {error}</p>
        <p className="text-[0.7rem] muted-text">
          The guide still explains how staking works. Open /staking when the APIs
          are reachable to read the fresh on-chain values.
        </p>
      </GlassCard>
    );
  }

  if (!data) return null;

  return (
    <div className="space-y-3">
      <div className="grid gap-3 md:grid-cols-2">
        {data.providers.map((provider) => (
          <GlassCard key={provider.id} className="space-y-3">
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="text-sm font-bold text-foreground">{provider.name}</div>
                <div className="text-[0.7rem] muted-text">{provider.tokenSymbol}</div>
              </div>
              <span className="rounded-full border border-gold/30 bg-gold/10 px-3 py-1 text-[0.6rem] font-bold uppercase tracking-widest text-gold-strong">
                {provider.status}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-x-4 gap-y-2 text-xs">
              <div className="muted-text">SOL per {provider.tokenSymbol}</div>
              <div className="text-right font-semibold tabular-nums text-foreground">
                {provider.rateSolPerToken === null
                  ? "--"
                  : formatNumber(provider.rateSolPerToken, 6)}
              </div>

              <div className="muted-text">Protocol reward fee</div>
              <div className="text-right tabular-nums text-foreground">
                {formatNumber(provider.rewardFeePct, 2)}%
              </div>

              <div className="muted-text">Delayed withdrawal fee</div>
              <div className="text-right tabular-nums text-foreground">
                {formatNumber(provider.withdrawalFeePct, 2)}%
              </div>

              <div className="muted-text">Instant exit fee band</div>
              <div className="text-right tabular-nums text-foreground">
                {formatNumber(provider.instantUnstakeFeeRangePct[0], 2)}–
                {formatNumber(provider.instantUnstakeFeeRangePct[1], 2)}%
              </div>

              <div className="muted-text">Liquidity depth</div>
              <div className="text-right text-foreground">{provider.liquidity}</div>

              <div className="muted-text">Exit route</div>
              <div className="text-right text-foreground">{provider.exitRoute}</div>
            </div>
          </GlassCard>
        ))}
      </div>

      {data.unavailable.length > 0 && (
        <p className="text-[0.7rem] text-rose-300">
          Unavailable right now:{" "}
          {data.unavailable.map((item) => item.id).join(", ")}.
        </p>
      )}

      <p className="text-[0.65rem] muted-text">
        Network: {data.network}. Last read: {formatUtc(data.lastUpdated)}. Source:{" "}
        {data.dataSource}. Fees and exit routes are published provider settings;
        exchange rates are read from the pool accounts.
      </p>
    </div>
  );
}
