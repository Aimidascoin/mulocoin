/**
 * Watchlist alert delivery helpers (pure logic).
 *
 * Discord is the v1 off-panel channel: each Pro wallet may store its own
 * Discord webhook URL (server-side, never echoed back) and receives one
 * batched message per monitoring run containing its critical/warning
 * watchlist alerts. Mentions are fully disabled in the payload — alert
 * text embeds validator names, which must never ping @everyone.
 */

export interface DiscordAlertLike {
  level: string;
  type: string;
  message: string;
  votePubkey: string;
  timestamp: number;
}

const DISCORD_WEBHOOK_RE =
  /^https:\/\/((canary|ptb)\.)?discord(app)?\.com\/api\/webhooks\/\d+\/[\w-]+$/;

/** Strict shape check for a Discord incoming-webhook URL. */
export function isDiscordWebhookUrl(url: string): boolean {
  return DISCORD_WEBHOOK_RE.test(url.trim());
}

/** Only critical/warning alerts are pushed off-panel; info stays in-app. */
export function isDiscordDeliverableLevel(level: string): boolean {
  return level === "CRITICAL" || level === "WARNING";
}

/**
 * Recent deliverable alerts for a watchlist, used for the digest sent when
 * a wallet first connects its webhook (history before the save is not
 * backfilled on later runs — only new alerts dispatch then).
 */
export function selectDigestAlerts<T extends DiscordAlertLike>(
  alerts: readonly T[],
  watchlist: readonly string[],
  sinceMs: number
): T[] {
  if (watchlist.length === 0) return [];
  const watched = new Set(watchlist);
  return alerts.filter(
    (a) =>
      watched.has(a.votePubkey) &&
      a.timestamp >= sinceMs &&
      isDiscordDeliverableLevel(a.level)
  );
}

export interface DiscordWebhookPayload {
  content: string;
  allowed_mentions: { parse: string[] };
}

const MAX_CONTENT_CHARS = 2000;

export function buildDiscordAlertPayload(
  alerts: readonly DiscordAlertLike[]
): DiscordWebhookPayload {
  const lines = alerts.map((a) => `[${a.level}] ${a.message}`);
  let content = lines.join("\n");
  if (content.length > MAX_CONTENT_CHARS) {
    content = `${content.slice(0, MAX_CONTENT_CHARS - 1)}…`;
  }
  return {
    content,
    allowed_mentions: { parse: [] },
  };
}
