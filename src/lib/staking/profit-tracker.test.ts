import { beforeEach, describe, expect, it } from "vitest";
import {
  clearLiquidRecord,
  loadLiquidRecord,
  loadLiquidRecords,
  migrateLegacyLiquidRecords,
  resolveLiquidRecord,
  restoreLiquidRecordFromChain,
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

const LEGACY_KEY = "solminer:liquid:position";
const OLD_PROVIDER_KEY = "solminer:liquid:positions";
const WALLET_KEY = "solminer:liquid:wallet-positions:v1";
const MIGRATED_KEY = "solminer:liquid:migrated-wallets:v1";
const CLEARED_KEY = "solminer:liquid:cleared-basis:v1";

const WALLET_A = "SolflareWallet111111111111111111111111111111";
const WALLET_B = "JupiterWallet222222222222222222222222222222";

beforeEach(() => {
  for (const key of [LEGACY_KEY, OLD_PROVIDER_KEY, WALLET_KEY, MIGRATED_KEY, CLEARED_KEY]) {
    storage.removeItem(key);
  }
});

describe("wallet-scoped liquid cost basis", () => {
  it("keeps mSOL and JitoSOL in separate slots for the same wallet", () => {
    saveLiquidRecord({ provider: "marinade", initialSol: 2, initialUsd: 300, date: 1 }, WALLET_A);
    saveLiquidRecord({ provider: "jito", initialSol: 0.09, initialUsd: 15, date: 2 }, WALLET_A);

    expect(loadLiquidRecord(WALLET_A, "marinade")).toMatchObject({ initialSol: 2, provider: "marinade" });
    expect(loadLiquidRecord(WALLET_A, "jito")).toMatchObject({ initialSol: 0.09, provider: "jito" });
    expect(Object.keys(loadLiquidRecords(WALLET_A)).sort()).toEqual(["jito", "marinade"]);
  });

  it("never shows wallet A's deposit under wallet B — the two-wallet case", () => {
    // Solflare deposited 0.18 into Jito; Jupiter deposited 0.09 into Marinade.
    saveLiquidRecord({ provider: "jito", initialSol: 0.18, initialUsd: null, date: 1 }, WALLET_A);
    saveLiquidRecord({ provider: "marinade", initialSol: 0.09, initialUsd: null, date: 2 }, WALLET_B);

    expect(loadLiquidRecord(WALLET_A, "jito")?.initialSol).toBe(0.18);
    expect(loadLiquidRecord(WALLET_B, "jito")).toBeNull();
    expect(loadLiquidRecord(WALLET_B, "marinade")?.initialSol).toBe(0.09);
    expect(loadLiquidRecord(WALLET_A, "marinade")).toBeNull();
    expect(loadLiquidRecords(WALLET_B)).toEqual({
      marinade: { initialSol: 0.09, initialUsd: null, date: 2, provider: "marinade" },
    });
  });

  it("ignores writes with no wallet or no provider", () => {
    saveLiquidRecord({ provider: "jito", initialSol: 1, initialUsd: null, date: 1 }, null);
    saveLiquidRecord({ initialSol: 1, initialUsd: null, date: 1 }, WALLET_A);

    expect(loadLiquidRecords(WALLET_A)).toEqual({});
  });

  it("clears only the exited provider of one wallet", () => {
    saveLiquidRecord({ provider: "marinade", initialSol: 2, initialUsd: null, date: 1 }, WALLET_A);
    saveLiquidRecord({ provider: "jito", initialSol: 0.09, initialUsd: null, date: 2 }, WALLET_A);
    saveLiquidRecord({ provider: "jito", initialSol: 0.5, initialUsd: null, date: 3 }, WALLET_B);

    clearLiquidRecord(WALLET_A, "jito");

    expect(loadLiquidRecord(WALLET_A, "jito")).toBeNull();
    expect(loadLiquidRecord(WALLET_A, "marinade")?.initialSol).toBe(2);
    // The other wallet is untouched.
    expect(loadLiquidRecord(WALLET_B, "jito")?.initialSol).toBe(0.5);
  });

  it("resolves only the record stored for this wallet + provider", () => {
    saveLiquidRecord({ provider: "jito", initialSol: 0.18, initialUsd: null, date: 1 }, WALLET_A);

    expect(resolveLiquidRecord("jito", loadLiquidRecords(WALLET_A))?.initialSol).toBe(0.18);
    expect(resolveLiquidRecord("marinade", loadLiquidRecords(WALLET_A))).toBeNull();
  });

  it("treats corrupt storage as empty instead of throwing", () => {
    storage.setItem(WALLET_KEY, "{not json");
    storage.setItem(MIGRATED_KEY, "[]");

    expect(loadLiquidRecords(WALLET_A)).toEqual({});
    expect(loadLiquidRecord(WALLET_A, "jito")).toBeNull();
  });
});

describe("migration of old browser records", () => {
  it("adopts an old per-provider record only into the wallet that holds that provider", () => {
    storage.setItem(
      OLD_PROVIDER_KEY,
      JSON.stringify({
        marinade: { initialSol: 0.09, initialUsd: null, date: 1 },
        jito: { initialSol: 0.18, initialUsd: null, date: 2 },
      })
    );

    migrateLegacyLiquidRecords(WALLET_A, { marinade: 0.09, jito: 0 });
    migrateLegacyLiquidRecords(WALLET_B, { marinade: 0, jito: 0.18 });

    expect(loadLiquidRecord(WALLET_A, "marinade")?.initialSol).toBe(0.09);
    expect(loadLiquidRecord(WALLET_A, "jito")).toBeNull();
    expect(loadLiquidRecord(WALLET_B, "jito")?.initialSol).toBe(0.18);
    expect(loadLiquidRecord(WALLET_B, "marinade")).toBeNull();
  });

  it("adopts an unattributed legacy record only when it is the sole funded provider", () => {
    storage.setItem(LEGACY_KEY, JSON.stringify({ initialSol: 0.09, initialUsd: null, date: 1 }));

    migrateLegacyLiquidRecords(WALLET_A, { marinade: 0, jito: 0.09 });

    expect(loadLiquidRecord(WALLET_A, "jito")?.initialSol).toBe(0.09);
    expect(loadLiquidRecord(WALLET_A, "marinade")).toBeNull();

    // A different wallet with both providers funded must not guess.
    storage.removeItem(MIGRATED_KEY);
    migrateLegacyLiquidRecords(WALLET_B, { marinade: 1, jito: 0.09 });
    expect(loadLiquidRecords(WALLET_B)).toEqual({});
  });

  it("does not adopt a legacy record whose amount disagrees with the sole funded balance", () => {
    // Regression: a partial balance load can make one provider look sole-
    // funded while the legacy basis actually belongs to the other provider's
    // deposit. Charging it across manufactures a phantom loss.
    storage.setItem(LEGACY_KEY, JSON.stringify({ initialSol: 0.18, initialUsd: null, date: 1 }));

    migrateLegacyLiquidRecords(WALLET_A, { marinade: 0.09, jito: 0 });

    expect(loadLiquidRecords(WALLET_A)).toEqual({});
  });

  it("waits for balances instead of marking the wallet migrated too early", () => {
    storage.setItem(
      OLD_PROVIDER_KEY,
      JSON.stringify({ jito: { initialSol: 0.18, initialUsd: null, date: 1 } })
    );

    migrateLegacyLiquidRecords(WALLET_A, { marinade: 0, jito: 0 });
    expect(loadLiquidRecord(WALLET_A, "jito")).toBeNull();

    migrateLegacyLiquidRecords(WALLET_A, { marinade: 0, jito: 0.09 });
    expect(loadLiquidRecord(WALLET_A, "jito")?.initialSol).toBe(0.18);
  });

  it("does not re-adopt an old record after the user clears it", () => {
    storage.setItem(
      OLD_PROVIDER_KEY,
      JSON.stringify({ jito: { initialSol: 0.18, initialUsd: null, date: 1 } })
    );
    migrateLegacyLiquidRecords(WALLET_A, { marinade: 0, jito: 0.09 });
    clearLiquidRecord(WALLET_A, "jito");

    migrateLegacyLiquidRecords(WALLET_A, { marinade: 0, jito: 0.09 });
    expect(loadLiquidRecord(WALLET_A, "jito")).toBeNull();
  });
});

describe("restore a missing basis from verified on-chain deposits", () => {
  const deposits = [
    { blockTimeMs: 1_764_357_527_000, depositedSol: 0.09 },
  ];

  it("restores the summed deposit and its real date when balances agree", () => {
    const record = restoreLiquidRecordFromChain(WALLET_A, "marinade", deposits, 0.089999999);
    expect(record).toMatchObject({
      provider: "marinade",
      initialSol: 0.09,
      date: 1_764_357_527_000,
    });
    expect(loadLiquidRecord(WALLET_A, "marinade")?.initialSol).toBe(0.09);
  });

  it("sums multiple deposits and uses the earliest date", () => {
    restoreLiquidRecordFromChain(
      WALLET_A,
      "jito",
      [
        { blockTimeMs: 2_000, depositedSol: 0.09 },
        { blockTimeMs: 1_000, depositedSol: 0.05 },
      ],
      0.14
    );
    expect(loadLiquidRecord(WALLET_A, "jito")).toMatchObject({
      initialSol: 0.14,
      date: 1_000,
    });
  });

  it("never overwrites an existing local record", () => {
    saveLiquidRecord({ provider: "marinade", initialSol: 0.5, initialUsd: null, date: 7 }, WALLET_A);
    expect(restoreLiquidRecordFromChain(WALLET_A, "marinade", deposits, 0.5)).toBeNull();
    expect(loadLiquidRecord(WALLET_A, "marinade")?.initialSol).toBe(0.5);
  });

  it("refuses a mismatched balance rather than inventing a huge loss", () => {
    expect(restoreLiquidRecordFromChain(WALLET_A, "marinade", deposits, 0.01)).toBeNull();
    expect(loadLiquidRecord(WALLET_A, "marinade")).toBeNull();
  });

  it("never resurrects a basis the user deliberately cleared", () => {
    clearLiquidRecord(WALLET_A, "marinade");
    expect(restoreLiquidRecordFromChain(WALLET_A, "marinade", deposits, 0.09)).toBeNull();
    expect(loadLiquidRecord(WALLET_A, "marinade")).toBeNull();
  });
});
