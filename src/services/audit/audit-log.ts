/**
 * Administrator action audit log.
 *
 * Records every authenticated admin interaction (and every rejected one) with
 * actor, source IP and outcome. Durable Redis list when configured, local JSON
 * file otherwise. This module never throws into the request path.
 */

import { promises as fs } from "fs";
import path from "path";
import { assertServerOnly } from "@/lib/server-safe";
import { log } from "@/lib/ops/logger";
import { clientIpFromHeaders } from "@/lib/security/rate-limit";
import { redisCommand, redisConfigured } from "@/lib/redis-rest";

assertServerOnly();

export type AuditStatus = "success" | "denied" | "info";

export interface AuditEntry {
  ts: string;
  action: string;
  actor: string | null;
  status: AuditStatus;
  detail?: string;
  ip: string | null;
  userAgent: string | null;
}

export interface AuditInput {
  action: string;
  actor?: string | null;
  status: AuditStatus;
  detail?: string;
  request?: Request;
}

const AUDIT_KEY = "mulo:audit";
const MAX_ENTRIES = 1_000;
const FILE_PATH =
  process.env.MULO_AUDIT_LOG || path.join("/tmp", "mulo-audit.json");

let cache: AuditEntry[] | null = null;
let writeQueue: Promise<void> = Promise.resolve();

async function persistRedis(entry: AuditEntry): Promise<void> {
  await redisCommand(["LPUSH", AUDIT_KEY, JSON.stringify(entry)]);
  await redisCommand(["LTRIM", AUDIT_KEY, 0, MAX_ENTRIES - 1]);
}

async function loadFile(): Promise<AuditEntry[]> {
  if (cache) return cache;
  try {
    const raw = await fs.readFile(FILE_PATH, "utf8");
    const parsed = JSON.parse(raw);
    cache = Array.isArray(parsed) ? (parsed as AuditEntry[]) : [];
  } catch {
    cache = [];
  }
  return cache;
}

async function persistFile(entry: AuditEntry): Promise<void> {
  const entries = await loadFile();
  entries.unshift(entry);
  cache = entries.slice(0, MAX_ENTRIES);
  writeQueue = writeQueue.then(async () => {
    try {
      await fs.mkdir(path.dirname(FILE_PATH), { recursive: true });
      await fs.writeFile(FILE_PATH, JSON.stringify(cache), "utf8");
    } catch (err) {
      log("error", "audit", "Audit file write failed", {
        error: err instanceof Error ? err.message : String(err),
      });
    }
  });
  await writeQueue;
}

export async function recordAudit(input: AuditInput): Promise<void> {
  const entry: AuditEntry = {
    ts: new Date().toISOString(),
    action: input.action,
    actor: input.actor ?? null,
    status: input.status,
    detail: input.detail,
    ip: input.request ? clientIpFromHeaders(input.request.headers) : null,
    userAgent: input.request?.headers.get("user-agent")?.slice(0, 200) ?? null,
  };

  log(input.status === "denied" ? "warn" : "info", "audit", entry.action, {
    status: entry.status,
    actor: entry.actor,
    detail: entry.detail,
    ip: entry.ip,
  });

  try {
    if (redisConfigured()) await persistRedis(entry);
    else await persistFile(entry);
  } catch (err) {
    log("error", "audit", "Audit persistence failed", {
      error: err instanceof Error ? err.message : String(err),
    });
  }
}

export async function readAudit(limit = 100): Promise<AuditEntry[]> {
  try {
    if (redisConfigured()) {
      const result = await redisCommand([
        "LRANGE",
        AUDIT_KEY,
        0,
        Math.max(0, limit - 1),
      ]);
      if (!Array.isArray(result)) return [];
      return result.map((value) => JSON.parse(String(value)) as AuditEntry);
    }
    const entries = await loadFile();
    return entries.slice(0, limit);
  } catch (err) {
    log("error", "audit", "Audit read failed", {
      error: err instanceof Error ? err.message : String(err),
    });
    return [];
  }
}
