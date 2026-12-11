import type { FunnelEvent } from "./funnel";

/**
 * Client funnel beacon. Sends ONLY allowlisted aggregate events to
 * /api/telemetry/funnel — never a wallet address, never the referral code
 * itself (just a boolean), never query strings. Fire-and-forget: failures
 * are swallowed so tracking can never break the product.
 */
export function trackFunnelEvent(event: FunnelEvent, path?: string, hasReferral = false): void {
  if (typeof window === "undefined") return;
  try {
    const payload = JSON.stringify({ event, path, hasReferral });
    const url = "/api/telemetry/funnel";
    if (navigator.sendBeacon) {
      const blob = new Blob([payload], { type: "application/json" });
      if (navigator.sendBeacon(url, blob)) return;
    }
    void fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: payload,
      keepalive: true,
    }).catch(() => undefined);
  } catch {
    /* tracking must never break the UX */
  }
}
