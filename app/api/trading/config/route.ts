import { NextResponse } from "next/server";
import { getPumpFunConfig } from "@/lib/pumpfun-config";

export const runtime = "nodejs";

export async function GET() {
  const config = getPumpFunConfig();
  return NextResponse.json({ success: true, data: config });
}