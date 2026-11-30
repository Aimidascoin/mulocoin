import { NextResponse } from "next/server";
import { verifyAdminSignature } from "@/lib/security/admin-auth";
import {
  getMonitoringStatus,
  runMonitoring,
} from "@/services/validator-intelligence/monitoring-service";
import { recordAudit } from "@/services/audit/audit-log";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

function isAuthorizedCron(request: Request): boolean {
  const secret = process.env.CRON_SECRET;
  if (!secret) return false;
  const header = request.headers.get("authorization");
  return header === `Bearer ${secret}`;
}

function unauthorized() {
  return NextResponse.json(
    {
      success: false,
      data: null,
      error:
        "A monitoring run requires either a valid CRON_SECRET or administrator wallet credentials.",
    },
    { status: 403 }
  );
}

export async function GET(request: Request) {
  const url = new URL(request.url);
  const requested = url.searchParams.get("run") === "1";

  if (!requested) {
    try {
      const status = await getMonitoringStatus();
      return NextResponse.json({ success: true, data: status });
    } catch (err) {
      return NextResponse.json(
        {
          success: false,
          data: null,
          error: err instanceof Error ? err.message : String(err),
        },
        { status: 503 }
      );
    }
  }

  // Scheduled invocations must authenticate. Never allow anonymous runs.
  if (!isAuthorizedCron(request)) {
    await recordAudit({
      action: "ai.monitor.run",
      actor: "cron",
      status: "denied",
      detail: "Invalid or missing CRON_SECRET.",
      request,
    });
    return unauthorized();
  }

  try {
    const summary = await runMonitoring();
    await recordAudit({
      action: "ai.monitor.run",
      actor: "cron",
      status: "success",
      request,
    });
    return NextResponse.json({ success: true, data: summary });
  } catch (err) {
    console.error("[ai/monitor] failed:", err);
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

export async function POST(request: Request) {
  const body = (await request.json().catch(() => null)) as {
    address?: string;
    nonce?: string;
    signature?: string;
  } | null;

  if (!body?.address || !body?.nonce || !body?.signature) {
    return NextResponse.json(
      {
        success: false,
        data: null,
        error: "address, nonce and signature are required.",
      },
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
      action: "ai.monitor.run",
      actor: body.address,
      status: "denied",
      detail: auth.reason,
      request,
    });
    return unauthorized();
  }

  await recordAudit({
    action: "ai.monitor.run",
    actor: body.address,
    status: "success",
    request,
  });

  try {
    const summary = await runMonitoring();
    return NextResponse.json({ success: true, data: summary });
  } catch (err) {
    console.error("[ai/monitor] failed:", err);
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
