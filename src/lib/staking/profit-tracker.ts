// Client-side profit tracking for staked positions.
// SOLMINER is non-custodial: we never hold user funds, so profit history is
// kept locally in the browser (localStorage) keyed by position. This is an
// estimate aid, not an accounting record.

export interface NativePositionRecord {
  pubkey: string; // stake account pubkey
  initialSol: number;
  initialUsd: number | null;
  date: number; // epoch ms
}

export type LiquidProviderId = "marinade" | "jito";

export interface LiquidPositionRecord {
  initialSol: number;
  initialUsd: number | null;
  date: number;
  /** Which liquid provider the record belongs to (older records omit it). */
  provider?: LiquidProviderId;
}

const NATIVE_KEY = "solminer:native:positions";
/** Legacy single slot; older builds could only track one liquid position. */
const LIQUID_KEY = "solminer:liquid:position";
/** Per-provider cost basis, so mSOL and JitoSOL are tracked separately. */
const LIQUID_MAP_KEY = "solminer:liquid:positions";

export function loadNativeRecords(): NativePositionRecord[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(NATIVE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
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

function readLegacyLiquidRecord(): LiquidPositionRecord | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(LIQUID_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return isLiquidRecord(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

function readLiquidMap(): Partial<Record<LiquidProviderId, LiquidPositionRecord>> {
  if (typeof window === "undefined") return {};
  try {
    const raw = window.localStorage.getItem(LIQUID_MAP_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    const out: Partial<Record<LiquidProviderId, LiquidPositionRecord>> = {};
    for (const id of ["marinade", "jito"] as const) {
      const rec = parsed?.[id];
      if (isLiquidRecord(rec)) out[id] = { ...rec, provider: id };
    }
    return out;
  } catch {
    return {};
  }
}

/** Every attributed record, keyed by provider. */
export function loadLiquidRecords(): Partial<Record<LiquidProviderId, LiquidPositionRecord>> {
  return readLiquidMap();
}

/**
 * Cost basis for one provider. Records written before provider attribution
 * existed are only returned when they carry the same provider; use
 * `resolveLiquidRecord` when a single funded provider should adopt a legacy
 * record.
 */
export function loadLiquidRecord(provider?: LiquidProviderId): LiquidPositionRecord | null {
  if (provider) return readLiquidMap()[provider] ?? null;
  return readLegacyLiquidRecord();
}

/**
 * Picks the record for a provider, adopting an unattributed legacy record only
 * when this provider is the sole one holding a balance. Returns null when the
 * attribution would be a guess.
 */
export function resolveLiquidRecord(
  provider: LiquidProviderId,
  records: Partial<Record<LiquidProviderId, LiquidPositionRecord>>,
  balances: Partial<Record<LiquidProviderId, number>>,
  legacy: LiquidPositionRecord | null = readLegacyLiquidRecord(),
): LiquidPositionRecord | null {
  const owned = records[provider];
  if (owned) return owned;
  if (!legacy) return null;
  if (legacy.provider) return legacy.provider === provider ? legacy : null;
  const funded = (["marinade", "jito"] as const).filter((id) => (balances[id] ?? 0) > 0);
  return funded.length === 1 && funded[0] === provider ? legacy : null;
}

/** Upsert the record for its provider (falls back to the legacy slot). */
export function saveLiquidRecord(rec: LiquidPositionRecord): void {
  if (typeof window === "undefined") return;
  try {
    if (!rec.provider) {
      window.localStorage.setItem(LIQUID_KEY, JSON.stringify(rec));
      return;
    }
    const map = readLiquidMap();
    map[rec.provider] = rec;
    window.localStorage.setItem(LIQUID_MAP_KEY, JSON.stringify(map));
  } catch {
    // ignore storage errors
  }
}

export function clearLiquidRecord(provider?: LiquidProviderId): void {
  if (typeof window === "undefined") return;
  try {
    if (!provider) {
      window.localStorage.removeItem(LIQUID_KEY);
      window.localStorage.removeItem(LIQUID_MAP_KEY);
      return;
    }
    const map = readLiquidMap();
    delete map[provider];
    window.localStorage.setItem(LIQUID_MAP_KEY, JSON.stringify(map));
    // A legacy record attributed to this provider is also stale.
    const legacy = readLegacyLiquidRecord();
    if (legacy && (legacy.provider === provider || legacy.provider === undefined)) {
      window.localStorage.removeItem(LIQUID_KEY);
    }
  } catch {
    // ignore
  }
}

export function profitPct(initial: number, current: number): number | null {
  if (!Number.isFinite(initial) || initial <= 0) return null;
  return ((current - initial) / initial) * 100;
}

export function daysSince(dateMs: number): number {
  return (Date.now() - dateMs) / (1000 * 60 * 60 * 24);
}
