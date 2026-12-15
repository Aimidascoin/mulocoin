import { NextResponse } from "next/server";
import { fetchTopHolders } from "@/services/mulocoin/holders";
import { cdnCacheHeaders } from "@/lib/http-cache";

export const runtime = "nodejs";

export async function GET() {
  try {
    const data = await fetchTopHolders();
    return NextResponse.json(
      { success: true, data },
      { headers: cdnCacheHeaders(90, { maxAge: 0 }) }
    );
  } catch (err) {
    console.error(
      "Holder data unavailable:",
      err instanceof Error ? err.message : String(err)
    );
    return NextResponse.json({
      success: true,
      data: {
        status: "unavailable",
        holders: [],
        holderCount: null,
        externalHolders: null,
        totalNonZero: null,
        error: "Holder data unavailable (awaiting on-chain data).",
      },
    });
  }
}
