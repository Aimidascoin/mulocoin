import { NextResponse } from "next/server";
import { validateFunnelEvent } from "@/lib/ops/funnel";
import { funnelStore } from "@/services/ops/funnel-store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Privacy-light funnel intake. Accepts ONLY allowlisted aggregate events
 * (see src/lib/ops/funnel.ts): no wallet addresses, IPs, or query strings
 * are stored. Always answers 204 so beacons never surface errors to users;
 * invalid payloads are silently dropped after validation.
 */
export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  const event = validateFunnelEvent(body);
  if (event) {
    await funnelStore.record(event);
  }
  return new NextResponse(null, { status: 204 });
}
