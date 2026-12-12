/**
 * Persistence adapters for the validator intelligence history store.
 *
 * All store logic lives in `history-store.ts`; this module only provides the
 * read / compare-and-set / reset primitive. The default adapter is a local JSON
 * file for development. When Upstash Redis credentials are present, the same
 * interface is backed by a durable, access-controlled, replicated store with
 * no changes to callers.
 */

import { promises as fs } from "fs";
import path from "path";
import {
  redisCompareAndSet,
  redisConfigured,
  redisDel,
  redisGet,
} from "@/lib/redis-rest";
import type {
  ValidatorAlert,
  ValidatorSnapshot,
} from "@/lib/intelligence/types";
import type { SourceDivergenceStats } from "@/lib/intelligence/divergence";
import type { RunCostStats } from "@/lib/intelligence/run-cost";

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
  /** RPC-vs-StakeWiz divergence measured on this run (data-quality guard). */
  divergence?: SourceDivergenceStats;
  /** Per-run cost measurement (cost optimizer v1 instrumentation). */
  cost?: RunCostStats;
}

export interface StoreData {
  version: 1;
  /** Incremented on every successful compare-and-set (Redis adapter). */
  casVersion?: number;
  snapshots: ValidatorSnapshot[];
  alerts: ValidatorAlert[];
  recommendations: StoredRecommendation[];
  sourceHealth: SourceHealth[];
  lastRun: number | null;
  runs: number;
}

export const EMPTY_STORE: StoreData = {
  version: 1,
  casVersion: 0,
  snapshots: [],
  alerts: [],
  recommendations: [],
  sourceHealth: [],
  lastRun: null,
  runs: 0,
};

export interface HistoryPersistence {
  /** Shown in the admin status card so operators know which backend is live. */
  readonly label: string;
  read(): Promise<StoreData>;
  /** Apply a mutation atomically; the adapter retries on concurrent writes. */
  mutate<T>(mutator: (data: StoreData) => T | Promise<T>): Promise<T>;
  reset(): Promise<void>;
  /** Last observed whole-document sizes in bytes (cost visibility). */
  stats?(): { readBytes: number | null; writeBytes: number | null };
}

/** Local JSON file with an in-memory cache and a serialised write queue. */
export function createFilePersistence(storePath: string): HistoryPersistence {
  let cache: StoreData | null = null;
  let writeQueue: Promise<void> = Promise.resolve();
  let lastReadBytes: number | null = null;
  let lastWriteBytes: number | null = null;

  async function load(): Promise<StoreData> {
    if (cache) return cache;
    try {
      const raw = await fs.readFile(storePath, "utf8");
      lastReadBytes = raw.length;
      const parsed = JSON.parse(raw) as Partial<StoreData>;
      cache = {
        ...EMPTY_STORE,
        ...parsed,
        snapshots: parsed.snapshots ?? [],
        alerts: parsed.alerts ?? [],
        recommendations: parsed.recommendations ?? [],
        sourceHealth: parsed.sourceHealth ?? [],
      };
    } catch {
      cache = { ...EMPTY_STORE };
    }
    return cache;
  }

  async function persist(): Promise<void> {
    const data = cache ?? { ...EMPTY_STORE };
    writeQueue = writeQueue.then(async () => {
      try {
        await fs.mkdir(path.dirname(storePath), { recursive: true });
        const text = JSON.stringify(data);
        lastWriteBytes = text.length;
        await fs.writeFile(storePath, text, "utf8");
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

  return {
    label: storePath,
    read: load,
    async mutate(mutator) {
      const data = await load();
      const result = await mutator(data);
      await persist();
      return result;
    },
    async reset() {
      cache = { ...EMPTY_STORE };
      lastReadBytes = null;
      lastWriteBytes = null;
      try {
        await fs.unlink(storePath);
      } catch {
        /* ignore */
      }
    },
    stats: () => ({ readBytes: lastReadBytes, writeBytes: lastWriteBytes }),
  };
}

const MAX_CAS_ATTEMPTS = 5;

/** Durable Upstash Redis adapter using a version-checked atomic write. */
export function createRedisPersistence(
  key = "mulo:intelligence:store"
): HistoryPersistence {
  let lastReadBytes: number | null = null;
  let lastWriteBytes: number | null = null;

  async function read(): Promise<StoreData> {
    const raw = await redisGet(key);
    lastReadBytes = raw ? raw.length : 0;
    if (!raw) return { ...EMPTY_STORE, snapshots: [], alerts: [], recommendations: [], sourceHealth: [] };
    try {
      const parsed = JSON.parse(raw) as Partial<StoreData>;
      return {
        ...EMPTY_STORE,
        ...parsed,
        snapshots: parsed.snapshots ?? [],
        alerts: parsed.alerts ?? [],
        recommendations: parsed.recommendations ?? [],
        sourceHealth: parsed.sourceHealth ?? [],
      };
    } catch {
      return { ...EMPTY_STORE };
    }
  }

  return {
    label: `redis:${key}`,
    read,
    async mutate(mutator) {
      for (let attempt = 0; attempt < MAX_CAS_ATTEMPTS; attempt += 1) {
        const current = await read();
        const next = await mutator(current);
        const expected = current.casVersion ?? 0;
        const document: StoreData = {
          ...current,
          casVersion: expected + 1,
        };
        const serialized = JSON.stringify(document);
        lastWriteBytes = serialized.length;
        const ok = await redisCompareAndSet(key, serialized, expected);
        if (ok) return next;
      }
      throw new Error("History store is busy; retry the request.");
    },
    async reset() {
      lastReadBytes = null;
      lastWriteBytes = null;
      await redisDel(key);
    },
    stats: () => ({ readBytes: lastReadBytes, writeBytes: lastWriteBytes }),
  };
}

export function createDefaultPersistence(): HistoryPersistence {
  if (redisConfigured()) {
    return createRedisPersistence(
      process.env.SOLMINER_INTELLIGENCE_REDIS_KEY?.trim() ||
        "mulo:intelligence:store"
    );
  }
  return createFilePersistence(
    process.env.SOLMINER_INTELLIGENCE_STORE ||
      path.join("/tmp", "solminer-intelligence.json")
  );
}
