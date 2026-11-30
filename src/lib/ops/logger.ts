/**
 * Structured JSON logger for server-side routes.
 *
 * Every line is a single JSON object so Vercel/Render log drains can parse it.
 * Sensitive field names are redacted before serialisation.
 */

import { assertServerOnly } from "@/lib/server-safe";

assertServerOnly();

const SENSITIVE_KEY =
  /api[-_ ]?key|token|secret|authorization|password|mnemonic|private[-_ ]?key|seed/i;
const REDACTED = "[REDACTED]";

export function redactFields(
  value: unknown,
  depth = 0
): unknown {
  if (depth > 4) return REDACTED;
  if (Array.isArray(value)) {
    return value.map((item) => redactFields(item, depth + 1));
  }
  if (value && typeof value === "object") {
    const output: Record<string, unknown> = {};
    for (const [key, item] of Object.entries(value)) {
      output[key] = SENSITIVE_KEY.test(key)
        ? REDACTED
        : redactFields(item, depth + 1);
    }
    return output;
  }
  return value;
}

export type LogLevel = "debug" | "info" | "warn" | "error";

export interface LogEntry {
  ts: string;
  level: LogLevel;
  scope: string;
  message: string;
  [key: string]: unknown;
}

export function log(
  level: LogLevel,
  scope: string,
  message: string,
  fields: Record<string, unknown> = {}
): LogEntry {
  const entry: LogEntry = {
    ts: new Date().toISOString(),
    level,
    scope,
    message,
    ...(redactFields(fields) as Record<string, unknown>),
  };
  const line = JSON.stringify(entry);
  if (level === "error" || level === "warn") console.error(line);
  else console.log(line);
  return entry;
}
