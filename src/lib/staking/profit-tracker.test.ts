import { beforeEach, describe, expect, it } from "vitest";
import {
  clearLiquidRecord,
  loadLiquidRecord,
  loadLiquidRecords,
  resolveLiquidRecord,
  saveLiquidRecord,
} from "./profit-tracker";

class MemoryStorage {
  private map = new Map<string, string>();
  getItem(key: string): string | null {
    return this.map.has(key) ? (this.map.get(key) as string) : null;
  }
  setItem(key: string, value: string): void {
    this.map.set(key, String(value));
  }
  removeItem(key: string): void {
    this.map.delete(key);
  }
}

const storage = new MemoryStorage();

// The tracker is browser-only, so give it a localStorage-shaped window.
Object.defineProperty(globalThis, "window", {
  value: { localStorage: storage },
  configurable: true,
  writable: true,
});

const MAP_KEY = "solminer:liquid:positions";
const LEGACY_KEY = "solminer:liquid:position";

beforeEach(() => {
  storage.removeItem(MAP_KEY);
  storage.removeItem(LEGACY_KEY);
});

describe("liquid cost basis", () => {
  it("keeps mSOL and JitoSOL in separate slots", () => {
    saveLiquidRecord({ provider: "marinade", initialSol: 2, initialUsd: 300, date: 1 });
    saveLiquidRecord({ provider: "jito", initialSol: 0.09, initialUsd: 15, date: 2 });

    expect(loadLiquidRecord("marinade")).toMatchObject({ initialSol: 2, provider: "marinade" });
    expect(loadLiquidRecord("jito")).toMatchObject({ initialSol: 0.09, provider: "jito" });
    expect(Object.keys(loadLiquidRecords()).sort()).toEqual(["jito", "marinade"]);
  });

  it("never shows one provider's deposit under the other", () => {
    saveLiquidRecord({ provider: "marinade", initialSol: 2, initialUsd: null, date: 1 });

    expect(loadLiquidRecord("jito")).toBeNull();
    expect(loadLiquidRecord("marinade")?.initialSol).toBe(2);
  });

  it("adopts an unattributed legacy record only when one provider is funded", () => {
    saveLiquidRecord({ initialSol: 0.09, initialUsd: null, date: 5 });
    const legacy = loadLiquidRecord();
    const records = loadLiquidRecords();

    expect(legacy).toMatchObject({ initialSol: 0.09 });
    expect(legacy?.provider).toBeUndefined();
    expect(
      resolveLiquidRecord("jito", records, { marinade: 0, jito: 0.09 }, legacy)?.initialSol
    ).toBe(0.09);
    // The same record must not also appear under the empty provider...
    expect(resolveLiquidRecord("marinade", records, { marinade: 0, jito: 0.09 }, legacy)).toBeNull();
    // ...nor anywhere once both providers hold something.
    expect(
      resolveLiquidRecord("jito", records, { marinade: 1, jito: 0.09 }, legacy)
    ).toBeNull();
  });

  it("does not hand an attributed legacy record to a different provider", () => {
    saveLiquidRecord({ provider: "marinade", initialSol: 1, initialUsd: null, date: 1 });
    const legacy = { initialSol: 1, initialUsd: null, date: 1, provider: "marinade" as const };

    expect(resolveLiquidRecord("jito", {}, { marinade: 0, jito: 1 }, legacy)).toBeNull();
    expect(resolveLiquidRecord("marinade", {}, { marinade: 1, jito: 0 }, legacy)?.initialSol).toBe(1);
  });

  it("prefers the per-provider slot over a legacy record", () => {
    saveLiquidRecord({ initialSol: 0.09, initialUsd: null, date: 1 });
    saveLiquidRecord({ provider: "jito", initialSol: 0.5, initialUsd: null, date: 2 });

    const legacy = loadLiquidRecord();
    expect(resolveLiquidRecord("jito", loadLiquidRecords(), { marinade: 0, jito: 0.5 }, legacy)?.initialSol).toBe(0.5);
  });

  it("clears only the provider that was fully exited", () => {
    saveLiquidRecord({ provider: "marinade", initialSol: 2, initialUsd: null, date: 1 });
    saveLiquidRecord({ provider: "jito", initialSol: 0.09, initialUsd: null, date: 2 });

    clearLiquidRecord("jito");

    expect(loadLiquidRecord("jito")).toBeNull();
    expect(loadLiquidRecord("marinade")?.initialSol).toBe(2);
  });

  it("drops a legacy record attributed to the provider being cleared", () => {
    storage.setItem(
      LEGACY_KEY,
      JSON.stringify({ initialSol: 0.09, initialUsd: null, date: 1, provider: "jito" })
    );

    clearLiquidRecord("jito");

    expect(loadLiquidRecord()).toBeNull();
  });

  it("treats corrupt storage as empty instead of throwing", () => {
    storage.setItem(MAP_KEY, "{not json");
    storage.setItem(LEGACY_KEY, "[]");

    expect(loadLiquidRecords()).toEqual({});
    expect(loadLiquidRecord()).toBeNull();
    expect(loadLiquidRecord("jito")).toBeNull();
  });
});
