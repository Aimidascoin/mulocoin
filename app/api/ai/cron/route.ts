import { NextResponse } from "next/server";
import { runMonitoring } from "@/services/validator-intelligence/monitoring-service";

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
    return NextResponse.json({ success: true, data: summary });
  } catch (err) {
    console.error("[ai/cron] failed:", err);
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
