import { NextResponse } from "next/server";

export const runtime = "nodejs";

interface AlertBody {
  type?: string;
  target?: number;
  direction?: string;
  address?: string;
}

export async function POST(request: Request) {
  const body = (await request.json().catch(() => null)) as AlertBody | null;
  if (!body) {
    return NextResponse.json({ success: false, error: "Invalid request body." }, { status: 400 });
  }
  const { type, target, direction } = body;
  if (type !== "price" && type !== "bonding-curve") {
    return NextResponse.json(
      { success: false, error: "Unsupported alert type." },
      { status: 400 }
    );
  }
  if (!(typeof target === "number" && target > 0)) {
    return NextResponse.json(
      { success: false, error: "A positive target value is required." },
      { status: 400 }
    );
  }
  if (direction !== "above" && direction !== "below") {
    return NextResponse.json(
      { success: false, error: "Direction must be 'above' or 'below'." },
      { status: 400 }
    );
  }
  if (body.address && !/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(body.address)) {
    return NextResponse.json(
      { success: false, error: "Invalid wallet address." },
      { status: 400 }
    );
  }

  return NextResponse.json({
    success: true,
    data: {
      accepted: true,
      mode: "local",
      note: "Server-side persistence is not configured (DATABASE_URL unset). This alert is stored securely in your browser.",
    },
  });
}

export async function GET() {
  return NextResponse.json({
    success: true,
    data: {
      mode: "local",
      note: "Server-side alert persistence is not configured (DATABASE_URL unset). Alerts are stored locally in your browser.",
    },
  });
}