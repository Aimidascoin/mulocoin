import { beforeEach, describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({
  raw: null as string | null,
  version: 0,
  configured: true,
  conflictOnce: false,
}));

vi.mock("@/lib/redis-rest", () => ({
  redisConfigured: () => state.configured,
  redisGet: async () => state.raw,
  redisSet: async (_key: string, value: string) => {
    state.raw = value;
  },
  redisDel: async () => {
    state.raw = null;
    state.version = 0;
  },
  redisCompareAndSet: async (
    _key: string,
    value: string,
    expected: number
  ) => {
    if (state.conflictOnce) {
      state.conflictOnce = false;
      return false;
    }
    if (expected !== state.version) return false;
    state.raw = value;
    state.version += 1;
    return true;
  },
}));

import {
  createDefaultPersistence,
  createRedisPersistence,
} from "./history-persistence";

const KEY = "mulo:intelligence:store";

describe("redis history persistence", () => {
  beforeEach(() => {
    state.raw = null;
    state.version = 0;
    state.configured = true;
    state.conflictOnce = false;
  });

  it("reads an empty store when the key is absent", async () => {
    const store = createRedisPersistence(KEY);
    const data = await store.read();
    expect(data.snapshots).toEqual([]);
    expect(data.runs).toBe(0);
  });

  it("persists a mutation with an incremented cas version", async () => {
    const store = createRedisPersistence(KEY);
    await store.mutate((data) => {
      data.runs = 3;
    });
    expect(state.version).toBe(1);
    const saved = JSON.parse(state.raw ?? "{}");
    expect(saved.runs).toBe(3);
    expect(saved.casVersion).toBe(1);
  });

  it("retries once after a compare-and-set conflict", async () => {
    const store = createRedisPersistence(KEY);
    state.conflictOnce = true;
    const result = await store.mutate((data) => {
      data.runs = 7;
      return data.runs;
    });
    expect(result).toBe(7);
    expect(state.version).toBe(1);
    expect(JSON.parse(state.raw ?? "{}").runs).toBe(7);
  });

  it("fails after repeated conflicts instead of silently losing data", async () => {
    const store = createRedisPersistence(KEY);
    state.conflictOnce = true;
    const original = state.version;
    state.version = 99; // permanent conflict
    await expect(store.mutate((data) => { data.runs = 1; })).rejects.toThrow(
      /busy/
    );
    state.version = original;
  });

  it("selects redis automatically when credentials are configured", () => {
    expect(createDefaultPersistence().label).toBe(`redis:${KEY}`);
    state.configured = false;
    expect(createDefaultPersistence().label).toContain("solminer-intelligence.json");
  });

  it("reports last read and write document byte sizes", async () => {
    const store = createRedisPersistence(KEY);
    state.raw = JSON.stringify({
      version: 1,
      snapshots: [],
      alerts: [],
      recommendations: [],
      sourceHealth: [],
      lastRun: null,
      runs: 5,
    });
    await store.read();
    expect(store.stats?.().readBytes).toBe(state.raw.length);

    await store.mutate((data) => {
      data.runs = 6;
    });
    expect(store.stats?.().writeBytes).toBe(state.raw.length);
    expect(store.stats?.().writeBytes).toBeGreaterThan(0);
  });
});
