import { describe, expect, it, vi } from "vitest";
import { createAlertDeduplicator } from "./alert-dedupe";
import { log, redactFields } from "./logger";

describe("redactFields", () => {
  it("redacts sensitive keys recursively but keeps safe values", () => {
    const result = redactFields({
      wallet: "abc",
      nested: { HELIUS_API_KEY: "secret", ok: true },
      items: [{ token: "x", label: "safe" }],
    }) as Record<string, unknown>;

    expect(result.wallet).toBe("abc");
    expect((result.nested as Record<string, unknown>).ok).toBe(true);
    expect((result.nested as Record<string, unknown>).HELIUS_API_KEY).toBe(
      "[REDACTED]"
    );
    const items = result.items as Array<Record<string, unknown>>;
    expect(items[0].token).toBe("[REDACTED]");
    expect(items[0].label).toBe("safe");
  });

  it("redacts private keys and seed phrases", () => {
    expect(redactFields({ privateKey: "x" })).toEqual({
      privateKey: "[REDACTED]",
    });
    expect(redactFields({ seed_phrase: "x" })).toEqual({
      seed_phrase: "[REDACTED]",
    });
  });
});

describe("log", () => {
  it("writes a single JSON line with a timestamp and redacted fields", () => {
    const spy = vi.spyOn(console, "log").mockImplementation(() => {});
    const entry = log("info", "test", "hello", { apiKey: "nope", count: 2 });
    spy.mockRestore();

    expect(entry.level).toBe("info");
    expect(entry.scope).toBe("test");
    expect(entry.apiKey).toBe("[REDACTED]");
    expect(entry.count).toBe(2);
    expect(typeof entry.ts).toBe("string");
  });

  it("marks errors with the error level", () => {
    const entry = log("error", "test", "boom");
    expect(entry.level).toBe("error");
    expect(entry.message).toBe("boom");
  });
});

describe("createAlertDeduplicator", () => {
  it("suppresses repeats inside the window and allows them after", () => {
    let now = 0;
    const allow = createAlertDeduplicator(60_000, () => now);
    expect(allow("health:degraded")).toBe(true);
    expect(allow("health:degraded")).toBe(false);
    now = 60_001;
    expect(allow("health:degraded")).toBe(true);
  });

  it("tracks keys independently", () => {
    const allow = createAlertDeduplicator(60_000, () => 0);
    expect(allow("a")).toBe(true);
    expect(allow("a")).toBe(false);
    expect(allow("b")).toBe(true);
  });
});
