/**
 * Funnel aggregate persistence (server-only).
 *
 * Durable when Upstash Redis is configured (same credentials as the rewards
 * ledger); otherwise aggregates live in instance memory — best-effort only,
 * the same caveat as the intelligence store's dev fallback. Recording never
 * throws into the request path: telemetry must not break the product.
 */

import { assertServerOnly } from "@/lib/server-safe";
import {
  applyFunnelEvent,
  parseFunnelDoc,
  summarizeFunnel,
  type FunnelDoc,
  type FunnelEventInput,
  type FunnelSummary,
} from "@/lib/ops/funnel";
import { redisConfigured, redisGet, redisSet } from "@/lib/redis-rest";
import { log } from "@/lib/ops/logger";

assertServerOnly();

const KEY = "mulo:ops:funnel:v1";

let memoryDoc: FunnelDoc | null = null;

async function readDoc(): Promise<FunnelDoc> {
  if (redisConfigured()) {
    try {
      return parseFunnelDoc(await redisGet(KEY));
    } catch {
      return memoryDoc ?? parseFunnelDoc(null);
    }
  }
  return memoryDoc ?? parseFunnelDoc(null);
}

async function writeDoc(doc: FunnelDoc): Promise<void> {
  memoryDoc = doc;
  if (!redisConfigured()) return;
  try {
    await redisSet(KEY, JSON.stringify(doc));
  } catch (err) {
    log("warn", "ops/funnel", "Aggregate persist failed (counts kept in memory)", {
      error: err instanceof Error ? err.message : String(err),
    });
  }
}

export const funnelStore = {
  async record(event: FunnelEventInput, now: number = Date.now()): Promise<void> {
    try {
      const doc = await readDoc();
      await writeDoc(applyFunnelEvent(doc, event, now));
    } catch (err) {
      log("warn", "ops/funnel", "Funnel record failed (ignored)", {
        error: err instanceof Error ? err.message : String(err),
      });
    }
  },

  async getDoc(): Promise<FunnelDoc> {
    return readDoc();
  },

  async getSummary(days = 7, now: number = Date.now()): Promise<FunnelSummary> {
    return summarizeFunnel(await readDoc(), now, days);
  },

  durable(): boolean {
    return redisConfigured();
  },
};
