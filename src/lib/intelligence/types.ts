/**
 * SOLMINER Validator Intelligence — shared types.
 *
 * These types are intentionally pure (no Solana/web3 imports) so the
 * deterministic engine can run in tests, the browser and the server.
 */

export type Confidence = "HIGH" | "MEDIUM" | "LOW";
export type RiskLevel = "LOW" | "MEDIUM" | "HIGH";
export type RecommendationProfile =
  | "CONSERVATIVE"
  | "BALANCED"
  | "REWARD_FOCUSED"
  | "DECENTRALISATION_FOCUSED";

export const RECOMMENDATION_PROFILES: RecommendationProfile[] = [
  "CONSERVATIVE",
  "BALANCED",
  "REWARD_FOCUSED",
  "DECENTRALISATION_FOCUSED",
];

export const SCORING_METHODOLOGY_VERSION = "SOLMINER-SCORE-1.0";

/** Category maximum points. Must sum to 100. */
export const SCORE_WEIGHTS = {
  reliability: 25,
  voting: 20,
  rewards: 20,
  commission: 15,
  consistency: 10,
  decentralisation: 5,
  operational: 5,
} as const;

export type ScoreCategory = keyof typeof SCORE_WEIGHTS;

export interface CommissionHistoryPoint {
  epoch: number;
  commission: number;
}

export interface StakeHistoryPoint {
  epoch: number;
  stakeLamports: number;
}

export interface SnapshotHistoryPoint {
  timestamp: number;
  uptimePct?: number | null;
  skipRatePct?: number | null;
  score?: number | null;
  commission?: number | null;
  activatedStakeLamports?: number | null;
}

/**
 * Raw validator data. Everything here is evidence; nothing here is a decision.
 * Optional fields may be missing — the scoring engine lowers confidence rather
 * than inventing values.
 */
export interface ValidatorRawData {
  votePubkey: string;
  nodePubkey: string;
  name?: string | null;

  commission: number;

  activatedStakeLamports: number;

  /** [epoch, credits, previousCredits] tuples from getVoteAccounts. */
  epochCredits?: Array<[number, number, number]> | null;
  lastVote: number;
  rootSlot?: number | null;
  epochVoteAccount: boolean;
  delinquent: boolean;

  // Optional evidence, generally from enrichment sources.
  uptimePct?: number | null;
  skipRatePct?: number | null;
  voteSuccessPct?: number | null;
  /** Gross estimated APY before commission, in percent. */
  estimatedApyPct?: number | null;
  jito?: boolean | null;
  mevCommissionPct?: number | null;

  commissionHistory?: CommissionHistoryPoint[] | null;
  stakeHistory?: StakeHistoryPoint[] | null;
  snapshotHistory?: SnapshotHistoryPoint[] | null;

  /** Age of the freshest evidence, in milliseconds. */
  dataFreshnessMs?: number | null;
  source?: string | null;
  sources?: string[] | null;
}

export interface ScoreContext {
  /** Total activated stake across the cluster, in lamports. */
  networkStakeLamports: number;
  /** Current epoch, if known. */
  currentEpoch?: number | null;
  /** Approximate base network staking yield (percent) before commission. */
  baseYieldPct?: number;
  /** Reference timestamp (ms). */
  now?: number;
}

export interface ScoreBreakdown {
  reliability: number;
  voting: number;
  rewards: number;
  commission: number;
  consistency: number;
  decentralisation: number;
  operational: number;
}

export interface ValidatorScore {
  votePubkey: string;
  methodologyVersion: string;
  computedAt: number;
  total: number;
  breakdown: ScoreBreakdown;
  /** Category scores normalised to 0..1, used by profile re-weighting. */
  normalized: ScoreBreakdown;
  confidence: Confidence;
  risk: RiskLevel;
  reasons: string[];
  warnings: string[];
  inputs: {
    commission: number;
    activatedStakeLamports: number;
    uptimePct: number | null;
    skipRatePct: number | null;
    netApyPct: number | null;
    grossApyPct: number | null;
    dataFreshnessMs: number | null;
    hasHistory: boolean;
  };
}

export interface RankedValidator {
  validator: ValidatorRawData;
  score: ValidatorScore;
  profileScore: number;
  rank: number;
}

export interface ValidatorSnapshot {
  timestamp: number;
  methodologyVersion: string;
  votePubkey: string;
  nodePubkey: string;
  name: string | null;
  commission: number;
  activatedStakeLamports: number;
  delinquent: boolean;
  epochVoteAccount: boolean;
  uptimePct: number | null;
  skipRatePct: number | null;
  netApyPct: number | null;
  score: number;
  confidence: Confidence;
  source: string | null;
}

export interface ValidatorAlert {
  id: string;
  level: "CRITICAL" | "WARNING" | "INFORMATION";
  votePubkey: string;
  type:
    | "DELINQUENT"
    | "ELIGIBILITY_FAILED"
    | "COMMISSION_INCREASE"
    | "COMMISSION_IMPROVEMENT"
    | "SKIP_RATE_INCREASE"
    | "SCORE_DROP"
    | "SCORE_IMPROVEMENT"
    | "STAKE_CHANGE"
    | "DATA_STALE"
    | "RECOVERED";
  message: string;
  evidence: Record<string, unknown>;
  timestamp: number;
}

export interface EligibilityResult {
  verified: boolean;
  network: "solana-mainnet";
  votePubkey: string;
  validator_identity: string | null;
  eligible_for_delegation: boolean;
  commission: number | null;
  delinquent: boolean | null;
  verification_timestamp: string;
  reason: string | null;
}

export interface RewardEstimate {
  amountSol: number;
  netApyPct: number;
  grossApyPct: number;
  solPriceUsd: number | null;
  weekly: { sol: number; usd: number | null };
  monthly: { sol: number; usd: number | null };
  annual: { sol: number; usd: number | null };
  disclaimer: string;
}

export interface RecommendationCandidate {
  validator: ValidatorRawData;
  score: ValidatorScore;
  profileScore: number;
  reasons: string[];
}

export interface Recommendation {
  profile: RecommendationProfile;
  methodologyVersion: string;
  generatedAt: number;
  primary: RecommendationCandidate | null;
  alternatives: RecommendationCandidate[];
  explanation: string;
  comparison: RecommendationCandidate[];
  meta: {
    validatorsAnalysed: number;
    eligible: number;
    dataSource: string;
    stale: boolean;
  };
}
