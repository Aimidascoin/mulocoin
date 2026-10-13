import { MULOCOIN } from "@/lib/mulocoin";

export interface OgTrustData {
  rugScore100: number | null;
  riskCount: number | null;
}

export interface OgReceiptData {
  rugScore100: number | null;
  riskCount: number | null;
  mintAuthorityRenounced: boolean | null;
  freezeAuthorityUnset: boolean | null;
}

export interface OgDailySnapshot {
  priceUsd: number | null;
  priceSol: number | null;
  curveSol: number | null;
  curveTarget: number | null;
  curvePct: number | null;
  holderCount: number | null;
  confirmedTrades: number | null;
  rugcheckScore: number | null;
  rugcheckRisks: number | null;
}

export interface OgDailyData {
  date: string;
  priceUsd: string;
  priceSol: string;
  curvePct: number;
  curveLabel: string;
  holders: string;
  trades: string;
  rugScore: string;
}

function fmtUsd(v: number | null): string {
  if (v === null || !Number.isFinite(v)) return "--";
  if (v >= 0.01) return `$${v.toFixed(2)}`;
  return `$${v.toPrecision(3)}`;
}

function fmtSol(v: number | null): string {
  if (v === null || !Number.isFinite(v)) return "--";
  if (v >= 0.01) return `${v.toFixed(4)} SOL`;
  return `${v.toPrecision(3)} SOL`;
}

function fmtInt(v: number | null): string {
  if (v === null || !Number.isFinite(v)) return "--";
  return Math.round(v).toLocaleString("en-US");
}

/** Pure mapper: verified snapshot -> share-card strings. Nulls stay visible as "--". */
export function toDailyShareData(
  s: OgDailySnapshot,
  now: Date = new Date()
): OgDailyData {
  const pct =
    s.curvePct !== null && Number.isFinite(s.curvePct)
      ? Math.min(100, Math.max(0, s.curvePct))
      : 0;
  const curveLabel =
    s.curveSol !== null && s.curveTarget !== null
      ? `${pct.toFixed(pct < 1 ? 2 : 1)}% · ${s.curveSol.toFixed(2)} / ${s.curveTarget} SOL`
      : "Curve data pending";
  return {
    date: now.toLocaleDateString("en-GB", {
      day: "numeric",
      month: "short",
      year: "numeric",
      timeZone: "UTC",
    }),
    priceUsd: fmtUsd(s.priceUsd),
    priceSol: fmtSol(s.priceSol),
    curvePct: pct,
    curveLabel,
    holders: fmtInt(s.holderCount),
    trades: fmtInt(s.confirmedTrades),
    rugScore:
      s.rugcheckScore !== null && Number.isFinite(s.rugcheckScore)
        ? `${Math.round(s.rugcheckScore)}/100`
        : "--",
  };
}

export async function fetchOgDaily(): Promise<OgDailyData> {
  try {
    const res = await fetch(`${BASE}/api/mulocoin/snapshot`, {
      next: { revalidate: 120 },
      signal: AbortSignal.timeout(15_000),
    });
    if (!res.ok) throw new Error(`snapshot ${res.status}`);
    const json = (await res.json()) as { data?: OgDailySnapshot };
    return toDailyShareData(json.data ?? ({} as OgDailySnapshot));
  } catch (err) {
    console.error(
      "OG daily fetch failed:",
      err instanceof Error ? err.message : String(err)
    );
    return toDailyShareData({} as OgDailySnapshot);
  }
}

const RUGCHECK_BASE = "https://api.rugcheck.xyz/v1/tokens";
const BASE =
  process.env.NEXT_PUBLIC_SITE_URL || "https://www.mulocoin.online";

const isFiniteNumber = (v: unknown): v is number =>
  typeof v === "number" && Number.isFinite(v);

export async function fetchOgTrust(): Promise<OgTrustData> {
  try {
    const res = await fetch(
      `${RUGCHECK_BASE}/${MULOCOIN.mint}/report/summary`,
      {
        next: { revalidate: 300 },
        signal: AbortSignal.timeout(15_000),
      }
    );
    if (!res.ok) {
      return { rugScore100: null, riskCount: null };
    }
    const json = (await res.json()) as {
      score?: number | null;
      score_normalised?: number | null;
      risks?: unknown[];
    };
    const normalised = json.score_normalised ?? json.score;
    const rugScore100 =
      normalised === null || normalised === undefined || Number.isNaN(normalised)
        ? null
        : Math.min(Math.max(Math.round(normalised * 100), 0), 100);
    return {
      rugScore100,
      riskCount: Array.isArray(json.risks) ? json.risks.length : 0,
    };
  } catch (err) {
    console.error(
      "OG RugCheck fetch failed:",
      err instanceof Error ? err.message : String(err)
    );
    return { rugScore100: null, riskCount: null };
  }
}

export async function fetchOgReceiptData(): Promise<OgReceiptData> {
  try {
    const res = await fetch(`${BASE}/api/mulocoin/trust`, {
      next: { revalidate: 300 },
      signal: AbortSignal.timeout(15_000),
    });
    if (!res.ok) return { rugScore100: null, riskCount: null, mintAuthorityRenounced: null, freezeAuthorityUnset: null };
    const json = (await res.json()) as {
      data?: {
        mintAuthority?: string | null;
        freezeAuthority?: string | null;
        rugcheck?: { score100?: number | null; risks?: unknown[] };
      };
    };
    const data = json.data ?? {};
    const score = data.rugcheck?.score100;
    return {
      rugScore100: isFiniteNumber(score)
        ? Math.min(Math.max(Math.round(score), 0), 100)
        : null,
      riskCount: Array.isArray(data.rugcheck?.risks) ? data.rugcheck!.risks!.length : 0,
      mintAuthorityRenounced: data.mintAuthority === null ? true : data.mintAuthority !== undefined ? false : null,
      freezeAuthorityUnset: data.freezeAuthority === null ? true : data.freezeAuthority !== undefined ? false : null,
    };
  } catch (err) {
    console.error(
      "OG receipt fetch failed:",
      err instanceof Error ? err.message : String(err)
    );
    return { rugScore100: null, riskCount: null, mintAuthorityRenounced: null, freezeAuthorityUnset: null };
  }
}