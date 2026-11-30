import { NextResponse } from "next/server";
import { runMonitoring } from "@/services/validator-intelligence/monitoring-service";
import { sendOpsAlert } from "@/lib/ops/alerts";
import { log } from "@/lib/ops/logger";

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
    });
    return NextResponse.json({ success: true, data: summary });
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
