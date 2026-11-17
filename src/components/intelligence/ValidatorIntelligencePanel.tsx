"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { GlassCard } from "@/components/ui/GlassCard";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import { formatNumber, formatSolShort, formatUsd, shortenAddress } from "@/lib/formatting";
import { estimateRewards } from "@/lib/intelligence/rewards";
import {
  RECOMMENDATION_PROFILES,
  type RecommendationProfile,
} from "@/lib/intelligence/types";

interface ScoreBreakdown {
  reliability: number;
  voting: number;
  rewards: number;
  commission: number;
  consistency: number;
  decentralisation: number;
  operational: number;
}

interface Candidate {
  validator: {
    votePubkey: string;
    nodePubkey: string;
    name?: string | null;
    commission: number;
    activatedStakeLamports: number;
    delinquent: boolean;
  };
  score: {
    total: number;
    confidence: "HIGH" | "MEDIUM" | "LOW";
    risk: "LOW" | "MEDIUM" | "HIGH";
    breakdown: ScoreBreakdown;
    inputs: {
      uptimePct: number | null;
      skipRatePct: number | null;
      netApyPct: number | null;
      grossApyPct: number | null;
    };
  };
  profileScore: number;
  reasons: string[];
}

interface RecommendationData {
  profile: RecommendationProfile;
  methodologyVersion: string;
  generatedAt: number;
  primary: Candidate | null;
  alternatives: Candidate[];
  comparison: Candidate[];
  explanation: string;
  meta: {
    validatorsAnalysed: number;
    eligible: number;
    dataSource: string;
    stale: boolean;
  };
  warnings: string[];
  historyCoverage: number;
}

const PROFILE_COPY: Record<RecommendationProfile, string> = {
  CONSERVATIVE: "Reliability and consistency first.",
  BALANCED: "Balanced reliability, rewards and commission.",
  REWARD_FOCUSED: "Competitive net rewards with a reliability floor.",
  DECENTRALISATION_FOCUSED: "Reliable validators that spread stake.",
};

function confidenceBadge(confidence: string) {
  const variant =
    confidence === "HIGH" ? "green" : confidence === "MEDIUM" ? "amber" : "red";
  return <Badge variant={variant}>{confidence}</Badge>;
}

function riskBadge(risk: string) {
  const variant = risk === "LOW" ? "green" : risk === "MEDIUM" ? "amber" : "red";
  return <Badge variant={variant}>{risk} risk</Badge>;
}

export interface SelectedValidator {
  votePubkey: string;
  nodePubkey: string;
  commission: number;
  activatedStakeLamports: number;
}

export function ValidatorIntelligencePanel({
  amountUsd,
  solPrice,
  onUseValidator,
}: {
  amountUsd: number;
  solPrice: number;
  onUseValidator: (validator: SelectedValidator) => void;
}) {
  const [profile, setProfile] = useState<RecommendationProfile>("BALANCED");
  const [data, setData] = useState<RecommendationData | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [useResult, setUseResult] = useState<{
    votePubkey: string;
    status: "verifying" | "verified" | "failed";
    message: string;
  } | null>(null);
  const requestId = useRef(0);

  const load = useCallback(
    async (target: RecommendationProfile, force = false) => {
      const id = ++requestId.current;
      setLoading(true);
      setError(null);
      try {
        const res = await fetch(
          `/api/ai/recommendation?profile=${target}${force ? "&force=1" : ""}`,
          { cache: "no-store" }
        );
        const json = await res.json();
        if (id !== requestId.current) return;
        if (!res.ok || !json.success) {
          throw new Error(json.error || "Recommendation unavailable.");
        }
        setData(json.data as RecommendationData);
      } catch (err) {
        if (id !== requestId.current) return;
        setError(err instanceof Error ? err.message : String(err));
      } finally {
        if (id === requestId.current) setLoading(false);
      }
    },
    []
  );

  useEffect(() => {
    const t = setTimeout(() => {
      void load(profile);
    }, 0);
    return () => clearTimeout(t);
  }, [load, profile]);

  const handleUse = useCallback(
    async (validator: SelectedValidator) => {
      const votePubkey = validator.votePubkey;
      setUseResult({
        votePubkey,
        status: "verifying",
        message: "Re-verifying against Solana mainnet…",
      });
      try {
        const res = await fetch("/api/ai/eligibility", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ votePubkey, expectedVotePubkey: votePubkey }),
        });
        const json = await res.json();
        const result = json.data as
          | { verified: boolean; reason: string | null; commission: number | null }
          | null;
        if (json.success && result?.verified) {
          setUseResult({
            votePubkey,
            status: "verified",
            message: `Verified on mainnet. Commission ${
              result.commission ?? "?"
            }%. Select an amount below, then press Delegate.`,
          });
          onUseValidator(validator);
        } else {
          setUseResult({
            votePubkey,
            status: "failed",
            message: result?.reason || json.error || "Verification failed.",
          });
        }
      } catch (err) {
        setUseResult({
          votePubkey,
          status: "failed",
          message: err instanceof Error ? err.message : String(err),
        });
      }
    },
    [onUseValidator]
  );

  const primary = data?.primary ?? null;
  const rewards = primary
    ? estimateRewards({
        amountSol: solPrice > 0 ? amountUsd / solPrice : 0,
        grossApyPct: primary.score.inputs.grossApyPct ?? 7,
        commissionPct: primary.validator.commission,
        solPriceUsd: solPrice > 0 ? solPrice : null,
      })
    : null;

  return (
    <GlassCard className="space-y-4" id="solminer-ai">
      <div className="flex items-start justify-between gap-3 flex-wrap">
        <div>
          <div className="flex items-center gap-2">
            <span className="text-[0.65rem] font-black tracking-[0.25em] text-gold">
              SOLMINER AI
            </span>
            <Badge variant="gold">Validator Intelligence</Badge>
          </div>
          <h2 className="text-lg font-bold text-foreground mt-1">
            Intelligent validator analysis
          </h2>
          <p className="text-xs muted-text mt-1">
            Independent scoring. Historical insight. Verified eligibility.
          </p>
        </div>
        <Button
          size="sm"
          variant="ghost"
          onClick={() => load(profile, true)}
          disabled={loading}
        >
          {loading ? "Analysing…" : "Refresh analysis"}
        </Button>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
        {RECOMMENDATION_PROFILES.map((p) => (
          <button
            key={p}
            type="button"
            onClick={() => setProfile(p)}
            title={PROFILE_COPY[p]}
            className={`rounded-xl border px-3 py-2 text-left transition-colors ${
              profile === p
                ? "border-gold bg-gold/10"
                : "border-white/10 bg-white/[0.02] hover:border-white/20"
            }`}
          >
            <div className="text-xs font-semibold text-foreground">
              {p
                .replace("DECENTRALISATION_FOCUSED", "DECENTRALISATION")
                .replace("REWARD_FOCUSED", "REWARD")
                .replace("CONSERVATIVE", "CONSERVATIVE")
                .replace("BALANCED", "BALANCED")}
            </div>
            <div className="text-[0.65rem] muted-text mt-0.5">
              {PROFILE_COPY[p]}
            </div>
          </button>
        ))}
      </div>

      {error && (
        <div className="rounded-xl border border-red-500/30 bg-red-500/5 p-3 text-xs text-red-300">
          {error}
        </div>
      )}

      {!data && loading && (
        <div className="text-sm muted-text">Fetching live mainnet validators…</div>
      )}

      {primary && (
        <div className="space-y-3">
          <div className="rounded-2xl border border-gold/30 bg-gold/[0.04] p-4">
            <div className="flex items-start justify-between gap-3 flex-wrap">
              <div>
                <div className="text-[0.65rem] font-bold tracking-widest text-gold">
                  RECOMMENDED FOR {data?.profile.replace("_", "-")}
                </div>
                <div className="text-base font-bold text-foreground mt-1">
                  {primary.validator.name ||
                    shortenAddress(primary.validator.votePubkey)}
                </div>
                <div className="text-[0.68rem] muted-text font-mono">
                  {primary.validator.votePubkey}
                </div>
              </div>
              <div className="text-right">
                <div className="text-2xl font-black text-gold">
                  {formatNumber(primary.score.total, 1)}
                  <span className="text-xs font-semibold text-foreground/50">/100</span>
                </div>
                <div className="text-[0.62rem] muted-text">
                  SOLMINER Score · {data?.methodologyVersion}
                </div>
                <div className="flex gap-1 justify-end mt-1">
                  {confidenceBadge(primary.score.confidence)}
                  {riskBadge(primary.score.risk)}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mt-4 text-sm">
              <div>
                <div className="text-[0.62rem] muted-text">Commission</div>
                <div className="font-semibold text-foreground">
                  {primary.validator.commission}%
                </div>
              </div>
              <div>
                <div className="text-[0.62rem] muted-text">Est. net APY</div>
                <div className="font-semibold text-foreground">
                  {primary.score.inputs.netApyPct !== null
                    ? `${formatNumber(primary.score.inputs.netApyPct, 2)}%`
                    : "--"}
                </div>
              </div>
              <div>
                <div className="text-[0.62rem] muted-text">Uptime</div>
                <div className="font-semibold text-foreground">
                  {primary.score.inputs.uptimePct !== null
                    ? `${formatNumber(primary.score.inputs.uptimePct, 2)}%`
                    : "--"}
                </div>
              </div>
              <div>
                <div className="text-[0.62rem] muted-text">Skip rate</div>
                <div className="font-semibold text-foreground">
                  {primary.score.inputs.skipRatePct !== null
                    ? `${formatNumber(primary.score.inputs.skipRatePct, 2)}%`
                    : "--"}
                </div>
              </div>
              <div>
                <div className="text-[0.62rem] muted-text">Delegated stake</div>
                <div className="font-semibold text-foreground">
                  {formatSolShort(
                    primary.validator.activatedStakeLamports / 1_000_000_000
                  )}
                </div>
              </div>
              <div>
                <div className="text-[0.62rem] muted-text">Profile fit</div>
                <div className="font-semibold text-foreground">
                  {formatNumber(primary.profileScore, 1)}/100
                </div>
              </div>
              <div>
                <div className="text-[0.62rem] muted-text">Updated</div>
                <div className="font-semibold text-foreground">
                  {data ? new Date(data.generatedAt).toLocaleTimeString() : "--"}
                </div>
              </div>
              <div>
                <div className="text-[0.62rem] muted-text">Eligibility</div>
                <div className="font-semibold text-emerald-400">
                  Verified at delegation
                </div>
              </div>
            </div>

            {rewards && (
              <div className="mt-3 rounded-xl border border-white/10 bg-white/[0.02] p-3">
                <div className="text-[0.62rem] muted-text">
                  Estimated rewards for {formatUsd(amountUsd)} staked
                </div>
                <div className="grid grid-cols-3 gap-2 mt-1 text-xs">
                  <div>
                    <div className="muted-text">Weekly</div>
                    <div className="font-semibold text-foreground">
                      {formatSolShort(rewards.weekly.sol)}
                    </div>
                  </div>
                  <div>
                    <div className="muted-text">Monthly</div>
                    <div className="font-semibold text-foreground">
                      {formatSolShort(rewards.monthly.sol)}
                    </div>
                  </div>
                  <div>
                    <div className="muted-text">Annual</div>
                    <div className="font-semibold text-foreground">
                      {formatSolShort(rewards.annual.sol)}
                    </div>
                  </div>
                </div>
              </div>
            )}

            <div className="mt-4">
              <div className="text-[0.65rem] font-bold tracking-widest text-foreground/70">
                WHY SOLMINER AI SELECTED THIS VALIDATOR
              </div>
              <ul className="mt-1.5 space-y-1 text-xs text-foreground/80">
                {primary.reasons.map((reason, idx) => (
                  <li key={idx} className="flex gap-1.5">
                    <span className="text-gold">·</span>
                    <span>{reason}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="mt-3 flex flex-wrap items-center gap-2">
              <Button
                variant="gold"
                size="sm"
                onClick={() =>
                  handleUse({
                    votePubkey: primary.validator.votePubkey,
                    nodePubkey: primary.validator.nodePubkey,
                    commission: primary.validator.commission,
                    activatedStakeLamports:
                      primary.validator.activatedStakeLamports,
                  })
                }
                disabled={useResult?.status === "verifying"}
              >
                {useResult?.status === "verifying" &&
                useResult.votePubkey === primary.validator.votePubkey
                  ? "Verifying…"
                  : "USE THIS VALIDATOR"}
              </Button>
              <span className="text-[0.65rem] muted-text">
                Re-verifies the vote account on mainnet. Selecting never signs a
                transaction.
              </span>
            </div>
            {useResult && (
              <div
                className={`mt-2 text-xs ${
                  useResult.status === "verified"
                    ? "text-emerald-400"
                    : useResult.status === "failed"
                      ? "text-red-300"
                      : "muted-text"
                }`}
              >
                {useResult.message}
              </div>
            )}
          </div>

          {data && data.alternatives.length > 0 && (
            <div>
              <div className="text-[0.65rem] font-bold tracking-widest text-foreground/70 mb-2">
                ALTERNATIVES
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                {data.alternatives.map((alt) => (
                  <div
                    key={alt.validator.votePubkey}
                    className="rounded-xl border border-white/10 bg-white/[0.02] p-3"
                  >
                    <div className="flex items-center justify-between">
                      <div className="text-sm font-semibold text-foreground">
                        {alt.validator.name ||
                          shortenAddress(alt.validator.votePubkey)}
                      </div>
                      <div className="text-sm font-bold text-gold">
                        {formatNumber(alt.score.total, 1)}
                      </div>
                    </div>
                    <div className="text-[0.65rem] muted-text">
                      {alt.validator.commission}% commission ·{" "}
                      {alt.score.inputs.netApyPct !== null
                        ? `${formatNumber(alt.score.inputs.netApyPct, 2)}% net APY`
                        : "APY --"}{" "}
                      · {alt.score.confidence} confidence
                    </div>
                    <div className="mt-2">
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() =>
                          handleUse({
                            votePubkey: alt.validator.votePubkey,
                            nodePubkey: alt.validator.nodePubkey,
                            commission: alt.validator.commission,
                            activatedStakeLamports:
                              alt.validator.activatedStakeLamports,
                          })
                        }
                      >
                        Use this validator
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="text-[0.62rem] muted-text">
            Analysed {data?.meta.validatorsAnalysed ?? 0} validators ·{" "}
            {data?.meta.eligible ?? 0} eligible · source {data?.meta.dataSource} ·
            history coverage{" "}
            {data ? `${Math.round((data.historyCoverage ?? 0) * 100)}%` : "0%"}
            {data?.meta.stale || data?.warnings.length ? " · data may be stale" : ""}
          </div>
        </div>
      )}

      {!primary && !loading && !error && (
        <div className="text-sm muted-text">
          No eligible validator currently meets the recommendation requirements.
        </div>
      )}

      <p className="text-[0.6rem] muted-text border-t border-white/5 pt-2">
        SOLMINER scores are independently calculated from live mainnet evidence.
        They are not third-party rankings and are not financial advice. A high
        score is not a guarantee of safety or future performance.
      </p>
    </GlassCard>
  );
}
