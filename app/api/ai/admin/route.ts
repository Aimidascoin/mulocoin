import { NextResponse } from "next/server";
import { verifyAdminSignature } from "@/lib/security/admin-auth";
import { scoredValidators } from "@/services/validator-intelligence/recommendation-service";
import { getMonitoringStatus } from "@/services/validator-intelligence/monitoring-service";
import { intelligenceStore } from "@/services/validator-intelligence/history-store";
import { recordAudit } from "@/services/audit/audit-log";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

function unauthorized() {
  return NextResponse.json(
    {
      success: false,
      data: null,
      error:
        "Administrator wallet signature required. This endpoint is restricted to the authorised creator wallet.",
    },
    { status: 403 }
  );
}

export async function GET() {
  // Read access is intentionally not open: the dashboard exposes raw
  // intelligence data. Authenticate with POST + wallet signature.
  return NextResponse.json(
    {
      success: false,
      data: null,
      error: "Use POST with administrator wallet credentials.",
    },
    { status: 405, headers: { Allow: "POST" } }
  );
}

export async function POST(request: Request) {
  const body = (await request.json().catch(() => null)) as {
    address?: string;
    nonce?: string;
    signature?: string;
  } | null;

  if (!body?.address || !body?.nonce || !body?.signature) {
    return NextResponse.json(
      { success: false, data: null, error: "address, nonce and signature are required." },
      { status: 400 }
    );
  }

  const auth = verifyAdminSignature({
    address: body.address,
    nonce: body.nonce,
    signature: body.signature,
  });
  if (!auth.ok) {
    await recordAudit({
      action: "ai.admin",
      actor: body.address,
      status: "denied",
      detail: auth.reason,
      request,
    });
    return unauthorized();
  }

  await recordAudit({
    action: "ai.admin",
    actor: body.address,
    status: "success",
    request,
  });

  try {
    const [validators, monitoring, recommendations] = await Promise.all([
      scoredValidators(),
      getMonitoringStatus(),
      intelligenceStore.getRecommendations(25),
    ]);

    const rows = validators.rows;
    const scores = rows.map((r) => r.score.total);
    const averageScore =
      scores.length > 0 ? scores.reduce((a, b) => a + b, 0) / scores.length : 0;
    const eligible = rows.filter(
      (r) => !r.validator.delinquent && r.validator.epochVoteAccount
    );
    const ineligible = rows.length - eligible.length;
    const deteriorating = monitoring.recentAlerts.filter(
      (a) => a.type === "SCORE_DROP" || a.type === "SKIP_RATE_INCREASE"
    ).length;

    return NextResponse.json({
      success: true,
      data: {
        summary: {
          monitored: validators.rows.length,
          analysed: validators.rows.length,
          eligible: eligible.length,
          ineligible,
          averageScore,
          historyCoverage: validators.historyCoverage,
          lastFetchedAt: validators.fetchedAt,
          source: validators.source,
          stale: validators.stale,
          deteriorating,
          methodologyVersion:
            validators.rows[0]?.score.methodologyVersion ?? null,
          networkStakeLamports: validators.networkStakeLamports,
        },
        topValidators: rows.slice(0, 10).map((r) => ({
          votePubkey: r.validator.votePubkey,
          name: r.validator.name ?? null,
          commission: r.validator.commission,
          score: r.score.total,
          confidence: r.score.confidence,
          risk: r.score.risk,
          netApyPct: r.score.inputs.netApyPct,
          breakdown: r.score.breakdown,
        })),
        rankings: validators.rankings,
        monitoring,
        recommendations,
        warnings: validators.warnings,
      },
    });
  } catch (err) {
    console.error("[ai/admin] failed:", err);
    return NextResponse.json(
      {
        success: false,
        data: null,
        error: err instanceof Error ? err.message : "Admin data unavailable.",
      },
      { status: 503 }
    );
  }
}
