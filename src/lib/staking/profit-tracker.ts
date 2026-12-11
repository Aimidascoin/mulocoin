// Client-side profit tracking for staked positions.
// SOLMINER is non-custodial: we never hold user funds, so profit history is
// kept locally in the browser (localStorage) keyed by position. This is an
// estimate aid, not an accounting record.
//
// Liquid records are scoped by WALLET and PROVIDER. Two wallets in the same
// browser must never share a cost basis, or one wallet's deposit gets compared
// against another wallet's balance and looks like a phantom loss.

export interface NativePositionRecord {
  pubkey: string; // stake account pubkey (already unique per wallet)
  initialSol: number;
  initialUsd: number | null;
  date: number; // epoch ms
}

export type LiquidProviderId = "marinade" | "jito";

export interface LiquidPositionRecord {
  initialSol: number;
  initialUsd: number | null;
  date: number;
  /** Which liquid provider the record belongs to. */
  provider?: LiquidProviderId;
}

const NATIVE_KEY = "solminer:native:positions";
/** Old single slot, before providers were tracked separately. */
const LIQUID_LEGACY_KEY = "solminer:liquid:position";
/** Old per-provider map, before wallet scoping. Kept read-only for migration. */
const LIQUID_PROVIDER_KEY = "solminer:liquid:positions";
/** Current store: wallet address -> provider -> record. */
const LIQUID_WALLET_KEY = "solminer:liquid:wallet-positions:v1";
/** Wallets whose old records have already been considered for migration. */
const LIQUID_MIGRATED_KEY = "solminer:liquid:migrated-wallets:v1";
/** Basis records the user deliberately cleared — never auto-restore these. */
const LIQUID_CLEARED_KEY = "solminer:liquid:cleared-basis:v1";

type LiquidByProvider = Partial<Record<LiquidProviderId, LiquidPositionRecord>>;
type LiquidByWallet = Record<string, LiquidByProvider>;

export function loadNativeRecords(): NativePositionRecord[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(NATIVE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as NativePositionRecord[]) : [];
  } catch {
    return [];
  }
}

export function saveNativeRecord(rec: NativePositionRecord): void {
  if (typeof window === "undefined") return;
  try {
    const existing = loadNativeRecords().filter((r) => r.pubkey !== rec.pubkey);
    existing.push(rec);
    window.localStorage.setItem(NATIVE_KEY, JSON.stringify(existing));
  } catch {
    // ignore storage errors
  }
}

export function removeNativeRecord(pubkey: string): void {
  if (typeof window === "undefined") return;
  try {
    const existing = loadNativeRecords().filter((r) => r.pubkey !== pubkey);
    window.localStorage.setItem(NATIVE_KEY, JSON.stringify(existing));
  } catch {
    // ignore
  }
}

function isLiquidRecord(value: unknown): value is LiquidPositionRecord {
  if (!value || typeof value !== "object") return false;
  const rec = value as LiquidPositionRecord;
  return typeof rec.initialSol === "number" && Number.isFinite(rec.initialSol);
}

function readJson(key: string): unknown {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function readWalletMap(): LiquidByWallet {
  const parsed = readJson(LIQUID_WALLET_KEY);
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return {};
  return parsed as LiquidByWallet;
}

function writeWalletMap(map: LiquidByWallet): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(LIQUID_WALLET_KEY, JSON.stringify(map));
  } catch {
    // ignore
  }
}

function readOldProviderMap(): LiquidByProvider {
  const parsed = readJson(LIQUID_PROVIDER_KEY);
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return {};
  const out: LiquidByProvider = {};
  for (const id of ["marinade", "jito"] as const) {
    const rec = (parsed as Record<string, unknown>)[id];
    if (isLiquidRecord(rec)) out[id] = { ...rec, provider: id };
  }
  return out;
}

function readLegacySingle(): LiquidPositionRecord | null {
  const parsed = readJson(LIQUID_LEGACY_KEY);
  return isLiquidRecord(parsed) ? parsed : null;
}

function readMigratedWallets(): string[] {
  const parsed = readJson(LIQUID_MIGRATED_KEY);
  return Array.isArray(parsed) ? parsed.filter((w): w is string => typeof w === "string") : [];
}

function markMigrated(walletPubkey: string): void {
  if (typeof window === "undefined") return;
  try {
    const list = readMigratedWallets();
    if (!list.includes(walletPubkey)) {
      window.localStorage.setItem(
        LIQUID_MIGRATED_KEY,
        JSON.stringify([...list, walletPubkey])
      );
    }
  } catch {
    // ignore
  }
}

function readClearedBasis(): Record<string, LiquidProviderId[]> {
  const parsed = readJson(LIQUID_CLEARED_KEY);
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return {};
  return parsed as Record<string, LiquidProviderId[]>;
}

function wasBasisCleared(walletPubkey: string, provider: LiquidProviderId): boolean {
  return Array.isArray(readClearedBasis()[walletPubkey])
    ? readClearedBasis()[walletPubkey].includes(provider)
    : false;
}

function markBasisRestored(walletPubkey: string, provider: LiquidProviderId): void {
  // A restored basis is a normal basis from now on; remove any old "cleared"
  // flag so a fresh deposit can be recorded normally.
  if (typeof window === "undefined") return;
  try {
    const map = readClearedBasis();
    const list = map[walletPubkey];
    if (Array.isArray(list)) {
      map[walletPubkey] = list.filter((p) => p !== provider);
      window.localStorage.setItem(LIQUID_CLEARED_KEY, JSON.stringify(map));
    }
  } catch {
    // ignore
  }
}

/** Deposit records for one wallet, keyed by provider. */
export function loadLiquidRecords(walletPubkey?: string | null): LiquidByProvider {
  if (!walletPubkey) return {};
  const recs = readWalletMap()[walletPubkey];
  return recs ? { ...recs } : {};
}

/** Cost basis for one wallet + provider. Never falls back to another wallet. */
export function loadLiquidRecord(
  walletPubkey: string | null,
  provider?: LiquidProviderId
): LiquidPositionRecord | null {
  if (!provider) return null;
  return loadLiquidRecords(walletPubkey)[provider] ?? null;
}

export function saveLiquidRecord(
  rec: LiquidPositionRecord,
  walletPubkey: string | null
): void {
  if (!walletPubkey || !rec.provider) return;
  try {
    const map = readWalletMap();
    const recs = map[walletPubkey] ?? {};
    recs[rec.provider] = rec;
    map[walletPubkey] = recs;
    writeWalletMap(map);
    markBasisRestored(walletPubkey, rec.provider);
  } catch {
    // ignore
  }
}

export function clearLiquidRecord(
  walletPubkey: string | null,
  provider?: LiquidProviderId
): void {
  if (!walletPubkey) return;
  try {
    const map = readWalletMap();
    if (!provider) {
      delete map[walletPubkey];
    } else {
      const recs = map[walletPubkey] ?? {};
      delete recs[provider];
      if (Object.keys(recs).length === 0) delete map[walletPubkey];
      else map[walletPubkey] = recs;
    }
    writeWalletMap(map);

    // Remember the user's intent so on-chain reconstruction does not silently
    // bring back a basis they just cleared.
    const cleared = readClearedBasis();
    const list = cleared[walletPubkey] ?? [];
    cleared[walletPubkey] = provider
      ? Array.from(new Set([...list, provider]))
      : ["marinade", "jito"];
    window.localStorage.setItem(LIQUID_CLEARED_KEY, JSON.stringify(cleared));
  } catch {
    // ignore
  }
}

/**
 * Rebuild a wallet + provider cost basis from VERIFIED on-chain deposits.
 *
 * - Never overwrites an existing local record.
 * - Never resurrects a basis the user deliberately cleared.
 * - Only writes when the reconstructed total agrees with the live balance,
 *   so a partial withdrawal cannot be misread as a market loss.
 *
 * Returns the record it wrote, or null when it chose not to.
 */
export function restoreLiquidRecordFromChain(
  walletPubkey: string | null,
  provider: LiquidProviderId,
  deposits: ReadonlyArray<{ blockTimeMs: number; depositedSol: number }>,
  currentSol: number
): LiquidPositionRecord | null {
  if (!walletPubkey || !provider) return null;
  if (loadLiquidRecord(walletPubkey, provider)) return null;
  if (wasBasisCleared(walletPubkey, provider)) return null;

  const valid = deposits.filter(
    (d) =>
      Number.isFinite(d.depositedSol) &&
      d.depositedSol > 0 &&
      Number.isFinite(d.blockTimeMs) &&
      d.blockTimeMs > 0
  );
  if (!valid.length) return null;

  const total = valid.reduce((sum, d) => sum + d.depositedSol, 0);
  if (!Number.isFinite(total) || total <= 0) return null;
  if (!Number.isFinite(currentSol) || currentSol <= 0) return null;
  // If the live position is far from the deposited total, something happened
  // on-chain (withdrawal, transfer). Leave the basis unset rather than invent
  // a loss; the on-chain deposit list is still shown to the user.
  if (Math.abs(currentSol - total) / total > 0.25) return null;

  const record: LiquidPositionRecord = {
    provider,
    initialSol: Number(total.toFixed(9)),
    initialUsd: null,
    date: Math.min(...valid.map((d) => d.blockTimeMs)),
  };
  saveLiquidRecord(record, walletPubkey);
  return record;
}

/**
 * Move pre-wallet-scoping records into the connected wallet's store, once.
 * A record is only adopted when this wallet actually holds that provider's
 * token, so a deposit made with one wallet can never be charged to another.
 * An unattributed legacy record is adopted only when it is this wallet's sole
 * funded provider — the old "guess" rule, now confined to one wallet.
 */
export function migrateLegacyLiquidRecords(
  walletPubkey: string | null,
  balances: Partial<Record<LiquidProviderId, number>>
): void {
  if (!walletPubkey || readMigratedWallets().includes(walletPubkey)) return;
  const funded = (["marinade", "jito"] as const).filter((id) => (balances[id] ?? 0) > 0);
  // Balances arrive asynchronously; do not mark the wallet migrated until we
  // can actually tell which providers it holds.
  if (funded.length === 0) return;

  try {
    const map = readWalletMap();
    const recs = map[walletPubkey] ?? {};
    const old = readOldProviderMap();

    for (const id of ["marinade", "jito"] as const) {
      if (!recs[id] && old[id] && (balances[id] ?? 0) > 0) {
        recs[id] = { ...old[id], provider: id };
      }
    }

    const legacy = readLegacySingle();
    if (legacy && !legacy.provider && funded.length === 1 && !recs[funded[0]]) {
      // Sole-funded can be a partial-load illusion (the other provider's
      // balance not fetched yet), so also require the legacy amount to agree
      // with this provider's live balance — the same 25% rule chain restore
      // uses. A mismatched legacy basis would charge one provider's deposit
      // to another and look like a phantom loss; chain restore rebuilds the
      // correct basis instead.
      const basis = balances[funded[0]] ?? 0;
      const agrees =
        basis > 0 &&
        legacy.initialSol > 0 &&
        Math.abs(basis - legacy.initialSol) / legacy.initialSol <= 0.25;
      if (agrees) {
        recs[funded[0]] = { ...legacy, provider: funded[0] };
      }
    }

    map[walletPubkey] = recs;
    writeWalletMap(map);
    markMigrated(walletPubkey);
  } catch {
    // ignore
  }
}

/** The cost basis stored for this wallet + provider (no cross-wallet guessing). */
export function resolveLiquidRecord(
  provider: LiquidProviderId,
  records: LiquidByProvider
): LiquidPositionRecord | null {
  return records[provider] ?? null;
}

export function profitPct(initial: number, current: number): number | null {
  if (!Number.isFinite(initial) || initial <= 0) return null;
  return ((current - initial) / initial) * 100;
}

export function daysSince(dateMs: number): number {
  return (Date.now() - dateMs) / (1000 * 60 * 60 * 24);
}
