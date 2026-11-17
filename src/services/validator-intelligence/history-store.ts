/**
 * SOLMINER Validator Intelligence Database — persistence adapter.
 *
 * The platform needs a durable historical store. This repo has no database
 * configured, so the adapter:
 *   - keeps a fast in-memory cache,
 *   - persists to a JSON file under /tmp (works locally and on a single
 *     server instance),
 *   - and is written behind an interface so a durable database (Postgres,
 *     Upstash Redis, etc.) can be dropped in without touching callers.
 *
 * See ARCHITECTURE.md for the production migration note.
 */

import { promises as fs } from "fs";
import path from "path";
import type {
  ValidatorAlert,
  ValidatorSnapshot,
} from "@/lib/intelligence/types";

export interface StoredRecommendation {
  id: string;
  timestamp: number;
  profile: string;
  votePubkey: string;
  methodologyVersion: string;
  score: number;
  confidence: string;
  commission: number;
  netApyPct: number | null;
  alternatives: string[];
}

export interface SourceHealth {
  source: string;
  ok: boolean;
  at: number;
  message?: string;
}

interface StoreData {
  version: 1;
  snapshots: ValidatorSnapshot[];
  alerts: ValidatorAlert[];
  recommendations: StoredRecommendation[];
  sourceHealth: SourceHealth[];
  lastRun: number | null;
  runs: number;
}

const EMPTY: StoreData = {
  version: 1,
  snapshots: [],
  alerts: [],
  recommendations: [],
  sourceHealth: [],
  lastRun: null,
  runs: 0,
};

const MAX_SNAPSHOTS = 100_000;
const MAX_ALERTS = 5_000;
const MAX_RECOMMENDATIONS = 10_000;
const MAX_SOURCE_HEALTH = 500;

const STORE_PATH =
  process.env.SOLMINER_INTELLIGENCE_STORE ||
  path.join("/tmp", "solminer-intelligence.json");

let cache: StoreData | null = null;
let writeQueue: Promise<void> = Promise.resolve();

async function load(): Promise<StoreData> {
  if (cache) return cache;
  try {
    const raw = await fs.readFile(STORE_PATH, "utf8");
    const parsed = JSON.parse(raw) as Partial<StoreData>;
    cache = {
      ...EMPTY,
      ...parsed,
      snapshots: parsed.snapshots ?? [],
      alerts: parsed.alerts ?? [],
      recommendations: parsed.recommendations ?? [],
      sourceHealth: parsed.sourceHealth ?? [],
    };
  } catch {
    cache = { ...EMPTY };
  }
  return cache;
}

async function persist(): Promise<void> {
  const data = cache ?? { ...EMPTY };
  writeQueue = writeQueue.then(async () => {
    try {
      await fs.mkdir(path.dirname(STORE_PATH), { recursive: true });
      await fs.writeFile(STORE_PATH, JSON.stringify(data), "utf8");
    } catch (err) {
      // Never let persistence break the request path.
      console.error(
        "[intelligence-store] persist failed:",
        err instanceof Error ? err.message : String(err)
      );
    }
  });
  return writeQueue;
}

function trim<T>(items: T[], max: number): T[] {
  return items.length > max ? items.slice(items.length - max) : items;
}

export const intelligenceStore = {
  async appendSnapshots(
    snapshots: ValidatorSnapshot[],
    meta: { runAt: number; source: string; sourceOk: boolean; message?: string }
  ): Promise<{ added: number }> {
    const data = await load();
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
        },
      ],
      MAX_SOURCE_HEALTH
    );
    await persist();
    return { added: toAdd.length };
  },

  async getHistory(votePubkey: string, days = 30): Promise<ValidatorSnapshot[]> {
    const data = await load();
    const since = Date.now() - days * 24 * 60 * 60 * 1000;
    return data.snapshots.filter(
      (s) => s.votePubkey === votePubkey && s.timestamp >= since
    );
  },

  async getAllHistory(days = 30): Promise<ValidatorSnapshot[]> {
    const data = await load();
    const since = Date.now() - days * 24 * 60 * 60 * 1000;
    return data.snapshots.filter((s) => s.timestamp >= since);
  },

  async getLatestByValidator(): Promise<Map<string, ValidatorSnapshot>> {
    const data = await load();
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
    const data = await load();
    data.alerts = trim([...data.alerts, ...alerts], MAX_ALERTS);
    await persist();
  },

  async getAlerts(limit = 100): Promise<ValidatorAlert[]> {
    const data = await load();
    return data.alerts.slice(-limit).reverse();
  },

  async appendRecommendation(rec: StoredRecommendation): Promise<void> {
    const data = await load();
    data.recommendations = trim(
      [...data.recommendations, rec],
      MAX_RECOMMENDATIONS
    );
    await persist();
  },

  async getRecommendations(limit = 100): Promise<StoredRecommendation[]> {
    const data = await load();
    return data.recommendations.slice(-limit).reverse();
  },

  async getStatus(): Promise<{
    snapshots: number;
    validatorsTracked: number;
    alerts: number;
    lastRun: number | null;
    runs: number;
    sourceHealth: SourceHealth[];
    storePath: string;
  }> {
    const data = await load();
    const validators = new Set(data.snapshots.map((s) => s.votePubkey));
    return {
      snapshots: data.snapshots.length,
      validatorsTracked: validators.size,
      alerts: data.alerts.length,
      lastRun: data.lastRun,
      runs: data.runs,
      sourceHealth: data.sourceHealth.slice(-20).reverse(),
      storePath: STORE_PATH,
    };
  },

  /** Test helper — clears the in-memory cache and file. */
  async reset(): Promise<void> {
    cache = { ...EMPTY };
    try {
      await fs.unlink(STORE_PATH);
    } catch {
      /* ignore */
    }
  },
};
