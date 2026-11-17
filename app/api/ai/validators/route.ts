import { NextResponse } from "next/server";
import { scoredValidators } from "@/services/validator-intelligence/recommendation-service";
import { cdnCacheHeaders } from "@/lib/http-cache";
import type { ValidatorScore } from "@/lib/intelligence/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const limitParam = Number(url.searchParams.get("limit"));
  const all = url.searchParams.get("all") === "1";
  const force = url.searchParams.get("force") === "1";
  const limit = Number.isFinite(limitParam) && limitParam > 0 ? limitParam : 50;

  try {
    const data = await scoredValidators({ force });
    const rows = (all ? data.rows : data.rows.slice(0, limit)).map((row) => ({
      votePubkey: row.validator.votePubkey,
      nodePubkey: row.validator.nodePubkey,
      name: row.validator.name ?? null,
      commission: row.validator.commission,
      activatedStakeLamports: row.validator.activatedStakeLamports,
      delinquent: row.validator.delinquent,
      uptimePct: row.score.inputs.uptimePct,
      skipRatePct: row.score.inputs.skipRatePct,
      netApyPct: row.score.inputs.netApyPct,
      score: row.score.total,
      confidence: row.score.confidence,
      risk: row.score.risk,
      breakdown: row.score.breakdown,
      methodologyVersion: row.score.methodologyVersion,
      eligible:
        !row.validator.delinquent && row.validator.epochVoteAccount,
    }));

    return NextResponse.json(
      {
        success: true,
        data: {
          rows,
          rankings: data.rankings,
          fetchedAt: data.fetchedAt,
          source: data.source,
          stale: data.stale,
          warnings: data.warnings,
          historyCoverage: data.historyCoverage,
          analysed: data.rows.length,
          methodologyVersion:
            data.rows[0]?.score.methodologyVersion ?? null,
          networkStakeLamports: data.networkStakeLamports,
        },
      },
      { headers: cdnCacheHeaders(30, { maxAge: 0 }) }
    );
  } catch (err) {
    console.error("[ai/validators] failed:", err);
    return NextResponse.json(
      {
        success: false,
        error:
          err instanceof Error ? err.message : "Could not load validators.",
        data: null,
      },
      { status: 503 }
    );
  }
}

export type ValidatorApiRow = {
  votePubkey: string;
  score: number;
  confidence: string;
  breakdown: ValidatorScore["breakdown"];
};
