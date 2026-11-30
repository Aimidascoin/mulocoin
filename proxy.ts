import { NextResponse, type NextRequest } from "next/server";
import {
  checkRateLimit,
  clientIpFromHeaders,
  createMemoryRateLimitStore,
  rateLimitTierForPath,
} from "@/lib/security/rate-limit";

/**
 * Next.js 16 Proxy (formerly Middleware). Runs at the edge before public API
 * routes, so abusive traffic never reaches an RPC-backed handler.
 *
 * The store is per edge instance; see SECURITY.md for the serverless caveat.
 */
const store = createMemoryRateLimitStore();

export function proxy(request: NextRequest) {
  const tier = rateLimitTierForPath(request.nextUrl.pathname);
  if (!tier) return NextResponse.next();

  const key = `${tier.name}:${clientIpFromHeaders(request.headers)}`;
  const result = checkRateLimit(store, key, tier.limit, tier.windowMs);
  const headers: Record<string, string> = {
    "X-RateLimit-Limit": String(result.limit),
    "X-RateLimit-Remaining": String(result.remaining),
  };

  if (!result.allowed) {
    headers["Retry-After"] = String(result.retryAfterSeconds);
    return NextResponse.json(
      {
        success: false,
        error: "Too many requests. Please retry shortly.",
        data: null,
      },
      { status: 429, headers }
    );
  }

  const response = NextResponse.next();
  for (const [name, value] of Object.entries(headers)) {
    response.headers.set(name, value);
  }
  return response;
}

export const config = {
  matcher: ["/api/:path*"],
};
