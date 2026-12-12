import { NextResponse } from "next/server";
import { runMonitoring } from "@/services/validator-intelligence/monitoring-service";
import { sendOpsAlert } from "@/lib/ops/alerts";
import { log } from "@/lib/ops/logger";
import { buildOwnerBriefReport } from "@/services/ops/owner-brief";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * Scheduled monitoring entry point (see vercel.json).
 *
 * Vercel Cron sends `Authorization: Bearer $CRON_SECRET` when CRON_SECRET is
 * configured on the project. Without the secret this route always refuses,
 * so a public caller can never trigger a run.
 */
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret) {
    return NextResponse.json(
      {
        success: false,
        data: null,
        error: "CRON_SECRET is not configured; scheduled monitoring is disabled.",
      },
      { status: 503 }
    );
  }
  if (request.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json(
      { success: false, data: null, error: "Unauthorized." },
      { status: 401 }
    );
  }

  try {
    const summary = await runMonitoring();
    log("info", "ai/cron", "Monitoring run completed", {
      alerts: Array.isArray(summary?.alerts) ? summary.alerts.length : null,
      snapshotsAdded: summary?.snapshotsAdded ?? null,
      validators: summary?.validators ?? null,
      sourceDivergenceRate: summary?.sourceDivergence?.rate ?? null,
      sourceDivergenceCompared: summary?.sourceDivergence?.compared ?? null,
      runDurationMs: summary?.cost?.durationMs ?? null,
      runRpcCalls: summary?.cost?.rpcCalls ?? null,
      enrichmentBytes: summary?.cost?.enrichmentBytes ?? null,
      storeDocBytes: summary?.cost?.storeDocBytes ?? null,
      alertDelivered: summary?.alertDelivery?.sent ?? null,
      alertDeliveryFailed: summary?.alertDelivery?.failed ?? null,
    });

    // Owner Daily Brief digest (backend intelligence): best-effort — a
    // failed brief must never fail the monitoring run that preceded it.
    let ownerBrief: {
      counts: { critical: number; warning: number; info: number };
      funnelPageViews7d: number | null;
    } | null = null;
    try {
      const report = await buildOwnerBriefReport();
      ownerBrief = {
        counts: report.counts,
        funnelPageViews7d: report.funnel7d?.pageViews ?? null,
      };
      log("info", "ai/cron", "Owner brief generated", {
        critical: report.counts.critical,
        warning: report.counts.warning,
        info: report.counts.info,
        funnelPageViews7d: report.funnel7d?.pageViews ?? null,
        funnelPageViews30d: report.funnel30d?.pageViews ?? null,
      });
      if (report.counts.critical > 0) {
        const codes = report.anomalies
          .filter((a) => a.severity === "critical")
          .map((a) => a.code)
          .join(", ");
        void sendOpsAlert({
          severity: "critical",
          title: "Owner brief: critical anomaly detected",
          detail: codes.slice(0, 300),
          dedupeKey: "owner-brief:critical",
        });
      }
    } catch (err) {
      log("warn", "ai/cron", "Owner brief generation failed (monitoring unaffected)", {
        error: err instanceof Error ? err.message : "Owner brief failed.",
      });
    }

    return NextResponse.json({ success: true, data: summary, ownerBrief });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Monitoring run failed.";
    log("error", "ai/cron", "Monitoring run failed", { error: message });
    void sendOpsAlert({
      severity: "critical",
      title: "Validator monitoring run failed",
      detail: message.slice(0, 300),
      dedupeKey: "cron:monitoring-failed",
    });
    return NextResponse.json(
      {
        success: false,
        data: null,
        error: err instanceof Error ? err.message : "Monitoring run failed.",
      },
      { status: 503 }
    );
  }
}
