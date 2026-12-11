"use client";

import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import { trackFunnelEvent } from "@/lib/ops/track-client";

/**
 * Invisible first-party funnel beacon (backend intelligence, Phase 1).
 * Records one aggregate page_view per route change. Skips /admin so the
 * owner's own visits never pollute the numbers. A referral landing on
 * /staking also records a referral_landing event — with a boolean only,
 * never the referral wallet itself.
 */
export function FunnelBeacon() {
  const pathname = usePathname();
  const lastSent = useRef<string | null>(null);

  useEffect(() => {
    if (!pathname || pathname.startsWith("/admin")) return;
    if (lastSent.current === pathname) return;
    lastSent.current = pathname;
    let hasReferral = false;
    try {
      hasReferral = new URLSearchParams(window.location.search).has("ref");
    } catch {
      hasReferral = false;
    }
    trackFunnelEvent("page_view", pathname, hasReferral);
    if (pathname === "/staking" && hasReferral) {
      trackFunnelEvent("referral_landing", pathname, true);
    }
  }, [pathname]);

  return null;
}
