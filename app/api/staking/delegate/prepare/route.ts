import { NextResponse } from "next/server";
import { validateDelegateRequest } from "@/lib/staking/delegate-request";
import { sendOpsAlert } from "@/lib/ops/alerts";
import { log } from "@/lib/ops/logger";
import {
  DelegatePrepareError,
  prepareNativeDelegation,
} from "@/services/staking/delegate-prepare";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { success: false, error: "Invalid JSON body.", data: null },
      { status: 400 }
    );
  }

  const validated = validateDelegateRequest(body);
  if (!validated.ok) {
    return NextResponse.json(
      { success: false, error: validated.error, data: null },
      { status: 400 }
    );
  }

  try {
    const result = await prepareNativeDelegation(validated.value);
    return NextResponse.json({ success: true, error: null, data: result });
  } catch (err) {
    if (err instanceof DelegatePrepareError) {
      log("warn", "staking/delegate/prepare", "Delegation refused", {
        status: err.status,
        reason: err.message,
      });
      return NextResponse.json(
        { success: false, error: err.message, data: null },
        { status: err.status }
      );
    }
    const message = err instanceof Error ? err.message : "Could not prepare delegation.";
    log("error", "staking/delegate/prepare", "Prepare failed unexpectedly", {
      error: message,
    });
    void sendOpsAlert({
      severity: "critical",
      title: "Delegation prepare failed",
      detail: message.slice(0, 300),
      dedupeKey: "staking:prepare-failed",
    });
    return NextResponse.json(
      { success: false, error: message, data: null },
      { status: 503 }
    );
  }
}
