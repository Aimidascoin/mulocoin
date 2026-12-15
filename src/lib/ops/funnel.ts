/**
 * Privacy-light funnel aggregates (pure logic, no I/O).
 *
 * Only daily counters are ever stored: event counts, page-path counts and a
 * has-referral boolean count. No wallet addresses, IPs, user agents, raw
 * referrers, or query strings are accepted — unknown input fields are
 * dropped by construction, so callers cannot smuggle identifiers in.
 */

export const FUNNEL_EVENTS = [
  "page_view",
  "referral_landing",
  "wallet_connect",
  "wallet_connect_failed",
  "trade_prepare",
  "trade_confirmed",
  "trade_connect_open",
  "trade_large_curve_warning",
  "trade_stale_quote_preview",
  "trade_high_impact_preview",
  "stake_prepare",
  "stake_confirmed",
  "stake_connect_open",
  "rewards_connect_open",
  "alert_created",
  "reward_claimed",
] as const;

export type FunnelEvent = (typeof FUNNEL_EVENTS)[number];

export interface FunnelEventInput {
  event: FunnelEvent;
  /** Pathname only (no query string), normalised server-side. */
  path?: string;
  /** True when the landing URL carried a referral code. The code itself is never sent. */
  hasReferral?: boolean;
}

export interface FunnelDay {
  events: Record<string, number>;
  pages: Record<string, number>;
  hasReferral: number;
}

export interface FunnelDoc {
  version: 1;
  updatedAt: number | null;
  days: Record<string, FunnelDay>;
}

export const EMPTY_FUNNEL_DOC: FunnelDoc = { version: 1, updatedAt: null, days: {} };

export const FUNNEL_RETENTION_DAYS = 90;
const MAX_PATH_LENGTH = 80;
const PATH_CHARS = /^[A-Za-z0-9\-_./]+$/;

const EVENT_SET = new Set<string>(FUNNEL_EVENTS);

export function utcDay(now: number = Date.now()): string {
  return new Date(now).toISOString().slice(0, 10);
}

function shiftDay(day: string, deltaDays: number): string {
  const d = new Date(`${day}T00:00:00.000Z`);
  d.setUTCDate(d.getUTCDate() + deltaDays);
  return d.toISOString().slice(0, 10);
}

/** Normalise a pathname: strip query/hash, collapse slashes, drop trailing slash (except root). Returns null when unsafe. */
export function normalizeFunnelPath(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const clean = raw.split("?")[0].split("#")[0].trim();
  if (!clean.startsWith("/") || clean.length > MAX_PATH_LENGTH) return null;
  if (!PATH_CHARS.test(clean)) return null;
  const collapsed = clean.replace(/\/{2,}/g, "/");
  const trimmed = collapsed.length > 1 ? collapsed.replace(/\/+$/, "") : collapsed;
  return trimmed || "/";
}

/** Validate untrusted telemetry input. Returns a sanitised event or null. */
export function validateFunnelEvent(input: unknown): FunnelEventInput | null {
  if (!input || typeof input !== "object") return null;
  const obj = input as Record<string, unknown>;
  if (typeof obj.event !== "string" || !EVENT_SET.has(obj.event)) return null;
  const event = obj.event as FunnelEvent;
  let path: string | undefined;
  if (obj.path !== undefined) {
    const normalized = normalizeFunnelPath(obj.path);
    if (normalized === null) return null;
    path = normalized;
  }
  return {
    event,
    path,
    hasReferral: obj.hasReferral === true,
  };
}

function emptyDay(): FunnelDay {
  return { events: {}, pages: {}, hasReferral: 0 };
}

/** Apply one validated event to a copy of the doc and prune beyond retention. Pure. */
export function applyFunnelEvent(
  doc: FunnelDoc,
  event: FunnelEventInput,
  now: number = Date.now()
): FunnelDoc {
  const day = utcDay(now);
  const next: FunnelDoc = {
    version: 1,
    updatedAt: now,
    days: {},
  };
  const cutoff = shiftDay(day, -(FUNNEL_RETENTION_DAYS - 1));
  for (const [d, value] of Object.entries(doc.days)) {
    if (d >= cutoff && d <= day) {
      next.days[d] = {
        events: { ...value.events },
        pages: { ...value.pages },
        hasReferral: value.hasReferral,
      };
    }
  }
  const bucket = next.days[day] ?? emptyDay();
  bucket.events[event.event] = (bucket.events[event.event] ?? 0) + 1;
  if (event.event === "page_view" && event.path) {
    bucket.pages[event.path] = (bucket.pages[event.path] ?? 0) + 1;
  }
  if (event.hasReferral) bucket.hasReferral += 1;
  next.days[day] = bucket;
  return next;
}

/** Parse a stored document defensively; anything unexpected becomes an empty doc. */
export function parseFunnelDoc(raw: string | null): FunnelDoc {
  if (!raw) return { ...EMPTY_FUNNEL_DOC, days: {} };
  try {
    const parsed = JSON.parse(raw) as Partial<FunnelDoc>;
    if (!parsed || typeof parsed !== "object" || !parsed.days || typeof parsed.days !== "object") {
      return { ...EMPTY_FUNNEL_DOC, days: {} };
    }
    const days: Record<string, FunnelDay> = {};
    for (const [day, value] of Object.entries(parsed.days)) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || !value || typeof value !== "object") continue;
      const v = value as Partial<FunnelDay>;
      days[day] = {
        events: sanitizeCounts(v.events),
        pages: sanitizeCounts(v.pages),
        hasReferral: nonNegativeInt(v.hasReferral),
      };
    }
    return {
      version: 1,
      updatedAt: typeof parsed.updatedAt === "number" ? parsed.updatedAt : null,
      days,
    };
  } catch {
    return { ...EMPTY_FUNNEL_DOC, days: {} };
  }
}

function nonNegativeInt(value: unknown): number {
  const n = typeof value === "number" ? value : Number(value);
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : 0;
}

function sanitizeCounts(value: unknown): Record<string, number> {
  if (!value || typeof value !== "object") return {};
  const out: Record<string, number> = {};
  for (const [key, count] of Object.entries(value as Record<string, unknown>)) {
    const n = nonNegativeInt(count);
    if (n > 0 && key.length <= MAX_PATH_LENGTH) out[key] = n;
  }
  return out;
}

export interface FunnelSummary {
  days: number;
  from: string;
  to: string;
  totals: Record<string, number>;
  pageViews: number;
  topPages: Array<{ path: string; views: number }>;
  hasReferral: number;
  /** Nullable rates when the denominator is zero. */
  rates: {
    walletConnectPerPageView: number | null;
    tradeIntentPerPageView: number | null;
    stakeIntentPerPageView: number | null;
    stakeConfirmedPerPageView: number | null;
  };
  previous: {
    pageViews: number;
    walletConnects: number;
    stakeConfirmed: number;
    pageViewChangePct: number | null;
    walletConnectChangePct: number | null;
    stakeConfirmedChangePct: number | null;
  };
  daily: Array<{ day: string; pageViews: number; walletConnects: number; stakeConfirmed: number }>;
  updatedAt: number | null;
}

function pctChange(current: number, previous: number): number | null {
  if (previous <= 0) return null;
  return Math.round(((current - previous) / previous) * 1000) / 10;
}

function rate(numerator: number, denominator: number): number | null {
  if (denominator <= 0) return null;
  return Math.round((numerator / denominator) * 10000) / 10000;
}

export function summarizeFunnel(
  doc: FunnelDoc,
  now: number = Date.now(),
  days = 7
): FunnelSummary {
  const windowDays = Math.max(1, Math.min(90, Math.floor(days) || 7));
  const to = utcDay(now);
  const from = shiftDay(to, -(windowDays - 1));
  const prevTo = shiftDay(from, -1);
  const prevFrom = shiftDay(prevTo, -(windowDays - 1));

  const totals: Record<string, number> = {};
  const pages: Record<string, number> = {};
  let hasReferral = 0;
  const daily: FunnelSummary["daily"] = [];
  let prevPageViews = 0;
  let prevWalletConnects = 0;
  let prevStakeConfirmed = 0;

  for (let offset = 0; offset < windowDays; offset += 1) {
    const day = shiftDay(from, offset);
    const bucket = doc.days[day];
    const pageViews = bucket?.events.page_view ?? 0;
    daily.push({
      day,
      pageViews,
      walletConnects: bucket?.events.wallet_connect ?? 0,
      stakeConfirmed: bucket?.events.stake_confirmed ?? 0,
    });
    if (!bucket) continue;
    for (const [event, count] of Object.entries(bucket.events)) {
      totals[event] = (totals[event] ?? 0) + count;
    }
    for (const [path, count] of Object.entries(bucket.pages)) {
      pages[path] = (pages[path] ?? 0) + count;
    }
    hasReferral += bucket.hasReferral;
  }

  for (let offset = 0; offset < windowDays; offset += 1) {
    const bucket = doc.days[shiftDay(prevFrom, offset)];
    if (!bucket) continue;
    prevPageViews += bucket.events.page_view ?? 0;
    prevWalletConnects += bucket.events.wallet_connect ?? 0;
    prevStakeConfirmed += bucket.events.stake_confirmed ?? 0;
  }

  const pageViews = totals.page_view ?? 0;
  const walletConnects = totals.wallet_connect ?? 0;
  const stakeConfirmed = totals.stake_confirmed ?? 0;
  const topPages = Object.entries(pages)
    .map(([path, views]) => ({ path, views }))
    .sort((a, b) => b.views - a.views || a.path.localeCompare(b.path))
    .slice(0, 5);

  return {
    days: windowDays,
    from,
    to,
    totals,
    pageViews,
    topPages,
    hasReferral,
    rates: {
      walletConnectPerPageView: rate(walletConnects, pageViews),
      tradeIntentPerPageView: rate(pages["/trade"] ?? 0, pageViews),
      stakeIntentPerPageView: rate(pages["/staking"] ?? 0, pageViews),
      stakeConfirmedPerPageView: rate(stakeConfirmed, pageViews),
    },
    previous: {
      pageViews: prevPageViews,
      walletConnects: prevWalletConnects,
      stakeConfirmed: prevStakeConfirmed,
      pageViewChangePct: pctChange(pageViews, prevPageViews),
      walletConnectChangePct: pctChange(walletConnects, prevWalletConnects),
      stakeConfirmedChangePct: pctChange(stakeConfirmed, prevStakeConfirmed),
    },
    daily,
    updatedAt: doc.updatedAt,
  };
}
