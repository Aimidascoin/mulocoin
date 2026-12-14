/**
 * Watchlist alert delivery (server-only).
 *
 * Storage (Redis, same credential pair as the intelligence store):
 * - `mulo:premium:webhook:<wallet>` — the wallet's own Discord webhook URL.
 *   Write-only from the API's perspective: never returned by any endpoint.
 * - `mulo:premium:watchers:<votePubkey>` — wallet index maintained on every
 *   watchlist save so dispatch never scans all wallets.
 *
 * Dispatch runs inside the daily monitoring run: critical/warning alerts
 * are grouped per watching wallet (re-verified against the wallet's actual
 * watchlist, so a stale index entry cannot leak alerts) and sent as one
 * batched Discord message per wallet. Best-effort throughout — delivery
 * failures are counted and logged, never thrown into the monitoring run.
 * Webhook URLs are never logged.
 */

import { assertServerOnly } from "@/lib/server-safe";
import { redisConfigured, redisDel, redisGet, redisSet } from "@/lib/redis-rest";
import type { ValidatorAlert } from "@/lib/intelligence/types";
import {
  buildDiscordAlertPayload,
  isDiscordDeliverableLevel,
  selectDigestAlerts,
  type DiscordWebhookPayload,
} from "@/lib/premium/delivery";
import { diffWatchlist } from "@/lib/premium/watchlist";
import { getWatchlist } from "./watchlist";
import { intelligenceStore } from "@/services/validator-intelligence/history-store";

assertServerOnly();

const WALLET_RE = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;
const MAX_WATCHERS_PER_VALIDATOR = 500;
const SEND_TIMEOUT_MS = 8000;

function webhookKey(wallet: string): string {
  return `mulo:premium:webhook:${wallet.toLowerCase()}`;
}

function watchersKey(votePubkey: string): string {
  return `mulo:premium:watchers:${votePubkey}`;
}

export async function getUserWebhook(wallet: string): Promise<string | null> {
  if (!redisConfigured()) return null;
  try {
    const value = await redisGet(webhookKey(wallet));
    return value && value.trim() ? value.trim() : null;
  } catch {
    return null;
  }
}

export async function hasUserWebhook(wallet: string): Promise<boolean> {
  return (await getUserWebhook(wallet)) !== null;
}

export async function setUserWebhook(wallet: string, url: string): Promise<boolean> {
  if (!redisConfigured()) return false;
  await redisSet(webhookKey(wallet), url.trim());
  return true;
}

export async function removeUserWebhook(wallet: string): Promise<boolean> {
  if (!redisConfigured()) return false;
  await redisDel(webhookKey(wallet));
  return true;
}

async function readWatchers(votePubkey: string): Promise<string[]> {
  try {
    const raw = await redisGet(watchersKey(votePubkey));
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return [
      ...new Set(
        parsed.filter(
          (v): v is string => typeof v === "string" && WALLET_RE.test(v)
        )
      ),
    ].slice(0, MAX_WATCHERS_PER_VALIDATOR);
  } catch {
    return [];
  }
}

export async function getWatchers(votePubkey: string): Promise<string[]> {
  if (!redisConfigured()) return [];
  return readWatchers(votePubkey);
}

async function addWatcher(votePubkey: string, wallet: string): Promise<void> {
  if (!redisConfigured()) return;
  const current = await readWatchers(votePubkey);
  if (current.includes(wallet)) return;
  const next = [...current, wallet].slice(0, MAX_WATCHERS_PER_VALIDATOR);
  await redisSet(watchersKey(votePubkey), JSON.stringify(next)).catch(
    () => undefined
  );
}

async function removeWatcher(votePubkey: string, wallet: string): Promise<void> {
  if (!redisConfigured()) return;
  const current = await readWatchers(votePubkey);
  if (!current.includes(wallet)) return;
  const next = current.filter((w) => w !== wallet);
  await redisSet(watchersKey(votePubkey), JSON.stringify(next)).catch(
    () => undefined
  );
}

/** Keep the validator->watchers index aligned after a watchlist save. */
export async function syncWatcherIndex(
  wallet: string,
  previous: readonly string[],
  next: readonly string[]
): Promise<void> {
  const { added, removed } = diffWatchlist(previous, next);
  await Promise.allSettled([
    ...added.map((v) => addWatcher(v, wallet)),
    ...removed.map((v) => removeWatcher(v, wallet)),
  ]);
}

export interface AlertDeliveryStats {
  sent: number;
  failed: number;
}

async function postToWebhook(
  url: string,
  payload: DiscordWebhookPayload
): Promise<{ ok: boolean; status: number | null }> {
  try {
    const res = await fetch(url, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(SEND_TIMEOUT_MS),
    });
    return { ok: res.ok, status: res.status };
  } catch {
    return { ok: false, status: null };
  }
}

export type SendTestResult =
  | { sent: true; status: number }
  | {
      sent: false;
      status: number | null;
      reason: "not_configured" | "rejected" | "unreachable";
      error: string;
    };

/** Sends a test message to the wallet's stored Discord webhook, if any. */
export async function sendTestAlert(wallet: string): Promise<SendTestResult> {
  const url = await getUserWebhook(wallet);
  if (!url) {
    return {
      sent: false,
      status: null,
      reason: "not_configured",
      error: "No Discord webhook configured for this wallet.",
    };
  }
  const payload = buildDiscordAlertPayload([
    {
      level: "INFORMATION",
      type: "TEST",
      message:
        "MuloCoin SOLMINER Pro: Discord alert delivery is connected. Critical and warning watchlist alerts will arrive here after daily monitoring runs.",
      votePubkey: "",
      timestamp: Date.now(),
    },
  ]);
  const { ok, status } = await postToWebhook(url, payload);
  if (ok && status !== null) return { sent: true, status };
  return status !== null
    ? {
        sent: false,
        status,
        reason: "rejected",
        error: `Discord rejected the test message (${status}). Check the webhook URL.`,
      }
    : {
        sent: false,
        status: null,
        reason: "unreachable",
        error: "Could not reach Discord. Check the webhook URL.",
      };
}

const DIGEST_WINDOW_MS = 7 * 24 * 60 * 60 * 1000;

/**
 * Sends the last 7 days of deliverable watchlist alerts to the wallet's
 * webhook, if any matched. Fired on webhook save so the connection is
 * proven (and useful) immediately instead of at the next matching alert.
 */
export async function sendWatchlistDigest(
  wallet: string
): Promise<{ sent: boolean; count: number; status: number | null }> {
  const url = await getUserWebhook(wallet);
  const watchlist = await getWatchlist(wallet).catch(() => null);
  if (!url || !watchlist?.length) return { sent: false, count: 0, status: null };
  const recent = await intelligenceStore.getAlerts(200).catch(() => []);
  const digest = selectDigestAlerts(
    recent,
    watchlist,
    Date.now() - DIGEST_WINDOW_MS
  );
  if (digest.length === 0) return { sent: false, count: 0, status: null };
  const { ok, status } = await postToWebhook(
    url,
    buildDiscordAlertPayload(digest)
  );
  return { sent: ok, count: digest.length, status };
}

export async function dispatchWatchlistAlerts(
  alerts: readonly ValidatorAlert[]
): Promise<AlertDeliveryStats> {
  const stats: AlertDeliveryStats = { sent: 0, failed: 0 };
  if (!redisConfigured()) return stats;

  const deliverable = alerts.filter((a) => isDiscordDeliverableLevel(a.level));
  if (deliverable.length === 0) return stats;

  const byValidator = new Map<string, ValidatorAlert[]>();
  for (const alert of deliverable) {
    const list = byValidator.get(alert.votePubkey) ?? [];
    list.push(alert);
    byValidator.set(alert.votePubkey, list);
  }

  const byWallet = new Map<string, ValidatorAlert[]>();
  for (const [votePubkey, validatorAlerts] of byValidator) {
    const watchers = await getWatchers(votePubkey).catch(() => []);
    for (const wallet of watchers) {
      // Re-verify against the wallet's actual watchlist: the index is a
      // hint, membership is the authority (stale entries cannot leak).
      const watchlist = await getWatchlist(wallet).catch(() => null);
      if (!watchlist?.includes(votePubkey)) continue;
      const existing = byWallet.get(wallet) ?? [];
      existing.push(...validatorAlerts);
      byWallet.set(wallet, existing);
    }
  }

  for (const [wallet, walletAlerts] of byWallet) {
    const url = await getUserWebhook(wallet).catch(() => null);
    if (!url) continue;
    const { ok, status } = await postToWebhook(
      url,
      buildDiscordAlertPayload(walletAlerts)
    );
    if (ok) {
      stats.sent += 1;
    } else {
      stats.failed += 1;
      console.warn(
        `[premium-alerts] Discord delivery failed (${status ?? "network"}) for a watchlist wallet`
      );
    }
  }
  return stats;
}
