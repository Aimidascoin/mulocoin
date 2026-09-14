import { MULOCOIN } from "@/lib/mulocoin";

export interface OgTrustData {
  rugScore100: number | null;
  riskCount: number | null;
}

const RUGCHECK_BASE = "https://api.rugcheck.xyz/v1/tokens";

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