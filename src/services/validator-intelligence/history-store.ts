/**
 * SOLMINER Validator Intelligence Database — store logic.
 *
 * Persistence is delegated to a pluggable adapter (local JSON file by default,
 * durable Upstash Redis when configured). All callers keep using the same
 * `intelligenceStore` object; see `history-persistence.ts` for the adapters.
 */

import type {
  ValidatorAlert,
  ValidatorSnapshot,
} from "@/lib/intelligence/types";
import type { SourceDivergenceStats } from "@/lib/intelligence/divergence";
import type { RunCostStats } from "@/lib/intelligence/run-cost";
import {
  createDefaultPersistence,
  type SourceHealth,
  type StoredRecommendation,
} from "./history-persistence";

export type { SourceHealth, StoredRecommendation } from "./history-persistence";

const MAX_SNAPSHOTS = 100_000;
const MAX_ALERTS = 5_000;
const MAX_RECOMMENDATIONS = 10_000;
const MAX_SOURCE_HEALTH = 500;

const persistence = createDefaultPersistence();

function trim<T>(items: T[], max: number): T[] {
  return items.length > max ? items.slice(items.length - max) : items;
}

export const intelligenceStore = {
  async appendSnapshots(
    snapshots: ValidatorSnapshot[],
    meta: {
      runAt: number;
      source: string;
      sourceOk: boolean;
      message?: string;
      divergence?: SourceDivergenceStats;
      cost?: RunCostStats;
    }
  ): Promise<{ added: number }> {
    return persistence.mutate((data) => {
      const lastByVote = new Map<string, number>();
      for (const snap of data.snapshots) {
        if (snap.votePubkey) lastByVote.set(snap.votePubkey, snap.timestamp);
      }
      const minGapMs = 6 * 60 * 60 * 1000;
      const toAdd = snapshots.filter((snap) => {
        const last = lastByVote.get(snap.votePubkey) ?? 0;
        return snap.timestamp - last >= minGapMs;
      });
      data.snapshots = trim([...data.snapshots, ...toAdd], MAX_SNAPSHOTS);
      data.lastRun = meta.runAt;
      data.runs += 1;
      data.sourceHealth = trim(
        [
          ...data.sourceHealth,
          {
            source: meta.source,
            ok: meta.sourceOk,
            at: meta.runAt,
            message: meta.message,
            divergence: meta.divergence,
            cost: meta.cost,
          },
        ],
        MAX_SOURCE_HEALTH
      );
      return { added: toAdd.length };
    });
  },

  async getHistory(votePubkey: string, days = 30): Promise<ValidatorSnapshot[]> {
    const data = await persistence.read();
    const since = Date.now() - days * 24 * 60 * 60 * 1000;
    return data.snapshots.filter(
      (s) => s.votePubkey === votePubkey && s.timestamp >= since
    );
  },

  async getAllHistory(days = 30): Promise<ValidatorSnapshot[]> {
    const data = await persistence.read();
    const since = Date.now() - days * 24 * 60 * 60 * 1000;
    return data.snapshots.filter((s) => s.timestamp >= since);
  },

  async getLatestByValidator(): Promise<Map<string, ValidatorSnapshot>> {
    const data = await persistence.read();
    const map = new Map<string, ValidatorSnapshot>();
    for (const snap of data.snapshots) {
      const prev = map.get(snap.votePubkey);
      if (!prev || snap.timestamp > prev.timestamp) {
        map.set(snap.votePubkey, snap);
      }
    }
    return map;
  },

  async appendAlerts(alerts: ValidatorAlert[]): Promise<void> {
    if (!alerts.length) return;
    await persistence.mutate((data) => {
      data.alerts = trim([...data.alerts, ...alerts], MAX_ALERTS);
    });
  },

  async getAlerts(limit = 100): Promise<ValidatorAlert[]> {
    const data = await persistence.read();
    return data.alerts.slice(-limit).reverse();
  },

  async appendRecommendation(rec: StoredRecommendation): Promise<void> {
    await persistence.mutate((data) => {
      data.recommendations = trim(
        [...data.recommendations, rec],
        MAX_RECOMMENDATIONS
      );
    });
  },

  async getRecommendations(limit = 100): Promise<StoredRecommendation[]> {
    const data = await persistence.read();
    return data.recommendations.slice(-limit).reverse();
  },

  /**
   * One-read context for recommend(): 90-day snapshot history plus the
   * latest recommendations (newest first) from a single store parse,
   * instead of two whole-document reads per public recommendation call.
   */
  async getRecommendationContext(): Promise<{
    history: ValidatorSnapshot[];
    recommendations: StoredRecommendation[];
  }> {
    const data = await persistence.read();
    const since = Date.now() - 90 * 24 * 60 * 60 * 1000;
    return {
      history: data.snapshots.filter((s) => s.timestamp >= since),
      recommendations: data.recommendations.slice(-10).reverse(),
    };
  },

  async getStatus(): Promise<{
    snapshots: number;
    validatorsTracked: number;
    alerts: number;
    lastRun: number | null;
    runs: number;
    sourceHealth: SourceHealth[];
    storePath: string;
    storeReadBytes: number | null;
    storeWriteBytes: number | null;
  }> {
    const data = await persistence.read();
    const byteStats = persistence.stats?.() ?? { readBytes: null, writeBytes: null };
    const validators = new Set(data.snapshots.map((s) => s.votePubkey));
    return {
      snapshots: data.snapshots.length,
      validatorsTracked: validators.size,
      alerts: data.alerts.length,
      lastRun: data.lastRun,
      runs: data.runs,
      sourceHealth: data.sourceHealth.slice(-20).reverse(),
      storePath: persistence.label,
      storeReadBytes: byteStats.readBytes,
      storeWriteBytes: byteStats.writeBytes,
    };
  },

  /**
   * Current whole-document size in bytes (serialized store). Measured by
   * monitoring runs to attribute persistence-write cost; daily cadence only.
   */
  async documentBytes(): Promise<number> {
    const data = await persistence.read();
    return JSON.stringify(data).length;
  },

  /** Test/operator helper — clears the active backend. */
  async reset(): Promise<void> {
    await persistence.reset();
  },
};
