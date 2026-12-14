/**
 * Optional LLM narration for the Owner Daily Brief (server-only).
 *
 * Disabled unless BOTH LLM_API_KEY and LLM_MODEL are configured (env,
 * server-side only — never NEXT_PUBLIC). LLM_API_URL may override the
 * OpenAI-compatible chat-completions endpoint. The model only rephrases
 * the deterministic report; output is accepted solely when every number
 * it mentions already exists in the report (see lib/ops/narrative), and
 * results are cached in Redis per report hash for one hour. Every failure
 * path returns null — the brief renders unchanged without narration.
 */

import { createHash } from "node:crypto";
import { assertServerOnly } from "@/lib/server-safe";
import { redisConfigured, redisGet, redisSet } from "@/lib/redis-rest";
import {
  buildNarrativePrompt,
  collectAllowedNumbers,
  validateNarration,
} from "@/lib/ops/narrative";

assertServerOnly();

export interface NarratorConfig {
  apiKey: string;
  model: string;
  endpoint: string;
}

const DEFAULT_ENDPOINT = "https://api.openai.com/v1/chat/completions";
const CACHE_TTL_MS = 60 * 60 * 1000;
const REQUEST_TIMEOUT_MS = 20_000;

export function getNarratorConfig(): NarratorConfig | null {
  const apiKey = process.env.LLM_API_KEY?.trim();
  const model = process.env.LLM_MODEL?.trim();
  if (!apiKey || !model) return null;
  return {
    apiKey,
    model,
    endpoint: process.env.LLM_API_URL?.trim() || DEFAULT_ENDPOINT,
  };
}

interface CachedNarrative {
  text: string;
  expiresAt: number;
}

function cacheKey(sourceHash: string): string {
  return `mulo:ops:narrative:${sourceHash}`;
}

async function readCache(hash: string): Promise<string | null> {
  if (!redisConfigured()) return null;
  try {
    const raw = await redisGet(cacheKey(hash));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<CachedNarrative>;
    if (
      typeof parsed.text === "string" &&
      typeof parsed.expiresAt === "number" &&
      parsed.expiresAt > Date.now()
    ) {
      return parsed.text;
    }
    return null;
  } catch {
    return null;
  }
}

async function writeCache(hash: string, text: string): Promise<void> {
  if (!redisConfigured()) return;
  const entry: CachedNarrative = { text, expiresAt: Date.now() + CACHE_TTL_MS };
  await redisSet(cacheKey(hash), JSON.stringify(entry)).catch(() => undefined);
}

export async function generateNarrative(source: unknown): Promise<string | null> {
  const config = getNarratorConfig();
  if (!config) return null;

  let serialized: string;
  try {
    serialized = JSON.stringify(source);
  } catch {
    return null;
  }
  const hash = createHash("sha256")
    .update(`${config.model}:${serialized}`)
    .digest("hex");

  const cached = await readCache(hash).catch(() => null);
  if (cached) return cached;

  const prompt = buildNarrativePrompt(source);
  let content: string | null = null;
  try {
    const res = await fetch(config.endpoint, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: `Bearer ${config.apiKey}`,
      },
      body: JSON.stringify({
        model: config.model,
        temperature: 0.2,
        max_tokens: 300,
        messages: [
          { role: "system", content: prompt.system },
          { role: "user", content: prompt.user },
        ],
      }),
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
    if (!res.ok) {
      console.warn(`[narrator] provider returned ${res.status}; brief uses deterministic text`);
      return null;
    }
    const json = (await res.json().catch(() => null)) as {
      choices?: Array<{ message?: { content?: unknown } }>;
    } | null;
    const raw = json?.choices?.[0]?.message?.content;
    content = typeof raw === "string" ? raw.trim() : null;
  } catch {
    return null;
  }
  if (!content) return null;

  const allowed = collectAllowedNumbers(source);
  if (!validateNarration(content, allowed)) {
    console.warn("[narrator] output failed numeric fidelity check; discarded");
    return null;
  }

  await writeCache(hash, content);
  return content;
}
