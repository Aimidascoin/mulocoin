import { NextResponse } from "next/server";

export const runtime = "nodejs";

const MAX_LENGTH = 400;
const ALLOWED_KEYS = new Set([
  "stage",
  "error",
  "errorName",
  "connecting",
  "selectedWallet",
  "storedWallet",
  "detectedWallets",
  "attempt",
  "connected",
  "hasPublicKey",
  "adapter",
  "side",
  "amount",
  "confirmed",
  "broadcast",
  "url",
  "name",
  "raw",
  "platform",
  "isMobile",
  "detected",
  "readyState",
  "adapterReady",
]);

export async function POST(request: Request) {
  const body = (await request.json().catch(() => null)) as
    | Record<string, unknown>
    | null;

  const payload: Record<string, unknown> = {};
  if (body && typeof body === "object") {
    for (const [key, value] of Object.entries(body)) {
      if (!ALLOWED_KEYS.has(key)) continue;
      const text = typeof value === "string" ? value.trim() : value;
      payload[key] =
        typeof text === "string" && text.length > MAX_LENGTH
          ? text.slice(0, MAX_LENGTH)
          : text;
    }
  }

  console.log("[trade/diagnostics]", JSON.stringify(payload));
  return NextResponse.json({ success: true });
}