import { afterEach, describe, expect, it, vi } from "vitest";

import { generateNarrative, getNarratorConfig } from "./narrator";

const SOURCE = {
  counts: { critical: 1, warning: 3, info: 0 },
  anomalies: [{ code: "TRADING_DISABLED", detail: "verification failing" }],
  intelligence: { validatorsTracked: 681 },
};

function chatCompletion(content: string) {
  return {
    ok: true,
    status: 200,
    json: async () => ({ choices: [{ message: { content } }] }),
  };
}

afterEach(() => {
  delete process.env.LLM_API_KEY;
  delete process.env.LLM_MODEL;
  delete process.env.LLM_API_URL;
  vi.unstubAllGlobals();
});

describe("getNarratorConfig", () => {
  it("is disabled without both key and model", () => {
    expect(getNarratorConfig()).toBeNull();
    process.env.LLM_API_KEY = "sk-test";
    expect(getNarratorConfig()).toBeNull();
    process.env.LLM_MODEL = "test-model";
    expect(getNarratorConfig()?.model).toBe("test-model");
    expect(getNarratorConfig()?.endpoint).toContain("chat/completions");
  });
});

describe("generateNarrative", () => {
  it("returns null when not configured (no fetch attempted)", async () => {
    const fetchSpy = vi.fn();
    vi.stubGlobal("fetch", fetchSpy);
    await expect(generateNarrative(SOURCE)).resolves.toBeNull();
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("returns validated narration from the provider", async () => {
    process.env.LLM_API_KEY = "sk-test";
    process.env.LLM_MODEL = "test-model";
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        chatCompletion("1 critical issue needs attention across 681 validators.")
      )
    );
    await expect(generateNarrative(SOURCE)).resolves.toContain("1 critical");
  });

  it("discards narration with invented numbers", async () => {
    process.env.LLM_API_KEY = "sk-test";
    process.env.LLM_MODEL = "test-model";
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => chatCompletion("Revenue grew 42% this week."))
    );
    await expect(generateNarrative(SOURCE)).resolves.toBeNull();
  });

  it("returns null on provider errors", async () => {
    process.env.LLM_API_KEY = "sk-test";
    process.env.LLM_MODEL = "test-model";
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => ({ ok: false, status: 500, json: async () => ({}) }))
    );
    await expect(generateNarrative(SOURCE)).resolves.toBeNull();
  });
});
