/**
 * SOLMINER live validator data engine.
 *
 * Raw evidence comes from Solana mainnet RPC (authoritative) and optionally
 * from Stakewiz for enrichment (uptime / skip rate / estimated APY). Third
 * parties provide *data*, never decisions.
 */

import { PublicKey } from "@solana/web3.js";
import { getServerConnection } from "@/services/solana/server";
import { assertServerOnly } from "@/lib/server-safe";
import type { ValidatorRawData } from "@/lib/intelligence/types";
import {
  computeSourceDivergence,
  stakewizCommissionToPct,
  DIVERGENCE_CRITICAL_RATE,
  DIVERGENCE_MIN_COMPARED,
  type SourceDivergenceStats,
} from "@/lib/intelligence/divergence";

assertServerOnly();

const STAKEWIZ_URL = "https://api.stakewiz.com/validators";
const ENRICH_TIMEOUT_MS = 8_000;
const ENRICH_LIMIT = 250;

const GENESIS: Record<string, string> = {
  "5eykt4UsFv8P8NJdTREpY1vzqKqZKvdpKuc147dw2N9d": "mainnet-beta",
  EtWTRABZaYq6iMfeYKouRu166VU2xqa1wcaWoxPkrZBG: "devnet",
  "4uhcVJyU9pJkvQyS88uRDiswHXSCkY3zQawwpjk2NsNY": "testnet",
};

let cachedCluster: string | null = null;

export async function detectCluster(): Promise<string | null> {
  if (cachedCluster) return cachedCluster;
  try {
    const connection = getServerConnection();
    const hash = await connection.getGenesisHash();
    cachedCluster = GENESIS[hash] ?? "unknown";
    return cachedCluster;
  } catch {
    return null;
  }
}

interface StakewizValidator {
  vote_identity?: string;
  identity?: string;
  name?: string;
  commission?: number;
  activated_stake?: number;
  uptime?: number;
  skip_rate?: number;
  apy_estimate?: number;
  jito?: boolean;
  mev_commission?: number;
}

interface Enrichment {
  name?: string;
  /** StakeWiz-reported commission — kept for divergence measurement only;
   * scoring always uses the RPC commission. */
  commissionPct?: number;
  uptimePct?: number;
  skipRatePct?: number;
  estimatedApyPct?: number;
  jito?: boolean;
  mevCommissionPct?: number;
  source: string;
}

async function fetchEnrichment(): Promise<{
  map: Map<string, Enrichment>;
  ok: boolean;
  message?: string;
  /** JSON payload bytes received (0 when nothing was read). */
  bytes: number;
}> {
  const map = new Map<string, Enrichment>();
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), ENRICH_TIMEOUT_MS);
    const res = await fetch(STAKEWIZ_URL, {
      signal: controller.signal,
      cache: "no-store",
      headers: { accept: "application/json" },
    });
    clearTimeout(timer);
    if (!res.ok) {
      return { map, ok: false, message: `stakewiz HTTP ${res.status}`, bytes: 0 };
    }
    const text = await res.text();
    const json = JSON.parse(text) as StakewizValidator[];
    if (!Array.isArray(json)) {
      return { map, ok: false, message: "stakewiz returned non-array payload", bytes: text.length };
    }
    for (const item of json) {
      const vote = item.vote_identity;
      if (!vote) continue;
      map.set(vote, {
        name: item.name,
        // StakeWiz commission is basis points (700 == 7%); convert to the
        // percent unit the divergence guard and RPC both use.
        commissionPct:
          typeof item.commission === "number"
            ? stakewizCommissionToPct(item.commission)
            : undefined,
        uptimePct: typeof item.uptime === "number" ? item.uptime : undefined,
        skipRatePct:
          typeof item.skip_rate === "number" ? item.skip_rate : undefined,
        estimatedApyPct:
          typeof item.apy_estimate === "number" ? item.apy_estimate : undefined,
        jito: typeof item.jito === "boolean" ? item.jito : undefined,
        mevCommissionPct:
          typeof item.mev_commission === "number" ? item.mev_commission : undefined,
        source: "stakewiz",
      });
    }
    return { map, ok: true, bytes: text.length };
  } catch (err) {
    return {
      map,
      ok: false,
      message: err instanceof Error ? err.message : String(err),
      bytes: 0,
    };
  }
}

export interface LiveValidatorsResult {
  validators: ValidatorRawData[];
  networkStakeLamports: number;
  fetchedAt: number;
  source: string;
  enrichmentOk: boolean;
  warnings: string[];
  /** RPC-vs-StakeWiz commission divergence for this fetch (data-quality guard). */
  divergence: SourceDivergenceStats;
  /** Logical Solana RPC calls issued by this fetch (cost accounting). */
  rpcCalls: number;
  /** StakeWiz JSON payload bytes received (0 when enrichment unavailable). */
  enrichmentBytes: number;
}

/**
 * Fetch every validator visible to the RPC, attach optional enrichment, and
 * return raw data ready for the deterministic scoring engine.
 */
export async function fetchLiveValidators(): Promise<LiveValidatorsResult> {
  const connection = getServerConnection();
  const fetchedAt = Date.now();
  const warnings: string[] = [];

  let rpcCalls = 0;
  rpcCalls += 1; // getVoteAccounts below — currently the fetch's only RPC call
  const [voteAccounts, enrichment] = await Promise.all([
    connection.getVoteAccounts(),
    fetchEnrichment(),
  ]);

  if (!enrichment.ok) {
    warnings.push(
      `Enrichment unavailable (${enrichment.message ?? "unknown"}); scoring RPC-only validators with reduced confidence.`
    );
  }

  const all = [...(voteAccounts.current ?? []), ...(voteAccounts.delinquent ?? [])];
  const byVote = new Map<string, (typeof all)[number]>();
  for (const v of all) byVote.set(v.votePubkey, v);

  // Enrich the highest-stake validators first to bound the payload.
  const voteList = [...byVote.values()];
  const topByStake = new Set(
    [...voteList]
      .sort((a, b) => b.activatedStake - a.activatedStake)
      .slice(0, ENRICH_LIMIT)
      .map((v) => v.votePubkey)
  );

  const validators: ValidatorRawData[] = voteList.map((v) => {
    const extra = topByStake.has(v.votePubkey)
      ? enrichment.map.get(v.votePubkey)
      : undefined;
    return {
      votePubkey: v.votePubkey,
      nodePubkey: v.nodePubkey,
      name: extra?.name ?? null,
      commission: v.commission,
      activatedStakeLamports: v.activatedStake,
      epochCredits: v.epochCredits,
      lastVote: v.lastVote,
      epochVoteAccount: v.epochVoteAccount,
      delinquent: (voteAccounts.delinquent ?? []).some(
        (d) => d.votePubkey === v.votePubkey
      ),
      uptimePct: extra?.uptimePct ?? null,
      skipRatePct: extra?.skipRatePct ?? null,
      estimatedApyPct: extra?.estimatedApyPct ?? null,
      jito: extra?.jito ?? null,
      mevCommissionPct: extra?.mevCommissionPct ?? null,
      dataFreshnessMs: 0,
      source: extra ? "rpc+stakewiz" : "rpc",
      sources: extra ? ["rpc", "stakewiz"] : ["rpc"],
    };
  });

  const networkStakeLamports = validators.reduce(
    (acc, v) => acc + v.activatedStakeLamports,
    0
  );

  // Data-quality guard: measure (never act on) StakeWiz-vs-RPC commission
  // disagreement over the enriched top set. RPC stays authoritative.
  const divergence = computeSourceDivergence({
    rpcValidators: voteList,
    topVotePubkeys: topByStake,
    enrichmentByVote: enrichment.map,
  });
  if (
    divergence.compared >= DIVERGENCE_MIN_COMPARED &&
    divergence.rate > DIVERGENCE_CRITICAL_RATE
  ) {
    warnings.push(
      `StakeWiz commission diverges from RPC on ${(divergence.rate * 100).toFixed(1)}% of ${divergence.compared} compared top validators; RPC remains authoritative, enrichment confidence reduced.`
    );
  }

  return {
    validators,
    networkStakeLamports,
    fetchedAt,
    source: enrichment.ok ? "rpc+stakewiz" : "rpc",
    enrichmentOk: enrichment.ok,
    warnings,
    divergence,
    rpcCalls,
    enrichmentBytes: enrichment.bytes,
  };
}

export interface VoteAccountEvidence {
  votePubkey: string;
  cluster: string | null;
  voteAccountExists: boolean;
  ownerProgramId: string | null;
  nodePubkey: string | null;
  epochVoteAccount: boolean;
  delinquent: boolean;
  commission: number | null;
  dataFetchedAt: number;
}

/**
 * Independently read a single vote account from mainnet for eligibility.
 * Never uses cached recommendations as proof.
 */
export async function fetchVoteAccountEvidence(
  votePubkey: string
): Promise<VoteAccountEvidence> {
  const connection = getServerConnection();
  const fetchedAt = Date.now();
  const [cluster, accountInfo, voteAccounts] = await Promise.all([
    detectCluster(),
    connection.getAccountInfo(new PublicKey(votePubkey)).catch(() => null),
    connection
      .getVoteAccounts()
      .catch(() => ({ current: [], delinquent: [] })),
  ]);

  const current = (voteAccounts.current ?? []).find(
    (v) => v.votePubkey === votePubkey
  );
  const delinquent = (voteAccounts.delinquent ?? []).find(
    (v) => v.votePubkey === votePubkey
  );
  const info = current ?? delinquent ?? null;

  return {
    votePubkey,
    cluster,
    voteAccountExists: Boolean(accountInfo),
    ownerProgramId: accountInfo?.owner?.toBase58() ?? null,
    nodePubkey: info?.nodePubkey ?? null,
    epochVoteAccount: info?.epochVoteAccount ?? false,
    delinquent: Boolean(delinquent),
    commission: info?.commission ?? null,
    dataFetchedAt: fetchedAt,
  };
}
