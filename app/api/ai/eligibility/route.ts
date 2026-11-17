import { NextResponse } from "next/server";
import { verifyValidatorEligibility } from "@/services/validator-intelligence/recommendation-service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const PUBKEY_RE = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;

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
  const { votePubkey, expectedVotePubkey } = (body ?? {}) as {
    votePubkey?: unknown;
    expectedVotePubkey?: unknown;
  };
  if (typeof votePubkey !== "string" || !PUBKEY_RE.test(votePubkey)) {
    return NextResponse.json(
      { success: false, error: "A valid votePubkey is required.", data: null },
      { status: 400 }
    );
  }
  if (
    expectedVotePubkey !== undefined &&
    expectedVotePubkey !== null &&
    (typeof expectedVotePubkey !== "string" || !PUBKEY_RE.test(expectedVotePubkey))
  ) {
    return NextResponse.json(
      { success: false, error: "expectedVotePubkey is invalid.", data: null },
      { status: 400 }
    );
  }

  try {
    const result = await verifyValidatorEligibility(
      votePubkey,
      typeof expectedVotePubkey === "string" ? expectedVotePubkey : votePubkey
    );
    return NextResponse.json({
      success: result.verified,
      data: result,
      error: result.verified ? null : result.reason,
    });
  } catch (err) {
    console.error("[ai/eligibility] failed:", err);
    return NextResponse.json(
      {
        success: false,
        error:
          err instanceof Error
            ? err.message
            : "Eligibility verification failed.",
        data: null,
      },
      { status: 503 }
    );
  }
}
