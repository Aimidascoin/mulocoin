import { describe, expect, it } from "vitest";

import {
  buildNarrativePrompt,
  collectAllowedNumbers,
  extractNumbers,
  validateNarration,
} from "./narrative";

describe("extractNumbers", () => {
  it("parses commas, decimals, percents and signs", () => {
    expect(extractNumbers("~4,590,000 MULO at 0.26% (-2.5x)")).toEqual([
      4590000, 0.26, -2.5,
    ]);
    expect(extractNumbers("no numbers here")).toEqual([]);
  });
});

describe("collectAllowedNumbers", () => {
  it("walks nested objects, arrays and numeric substrings", () => {
    const allowed = collectAllowedNumbers({
      counts: { critical: 1, warning: 3 },
      detail: "worth ~4,590,000 MULO (>80% = critical)",
      list: [{ value: 0.63 }],
      flag: true,
      missing: null,
    });
    expect(allowed).toContain(1);
    expect(allowed).toContain(3);
    expect(allowed).toContain(4590000);
    expect(allowed).toContain(80);
    expect(allowed).toContain(0.63);
  });
});

describe("validateNarration", () => {
  const allowed = [1, 3, 0, 681, 0.63, 4590000];

  it("accepts text whose numbers all come from the source", () => {
    expect(
      validateNarrationWith(["1 critical and 3 warnings across 681 validators."], allowed)
    ).toBe(true);
  });

  it("rejects invented numbers", () => {
    expect(
      validateNarrationWith(["Revenue grew 42% this week."], allowed)
    ).toBe(false);
  });

  it("rejects empty and oversized text", () => {
    expect(validateNarrationWith(["   "], allowed)).toBe(false);
    expect(validateNarrationWith(["x".repeat(2001)], allowed)).toBe(false);
  });

  it("tolerates rounding-level differences only", () => {
    expect(validateNarrationWith(["681 validators checked."], allowed)).toBe(true);
    expect(validateNarrationWith(["682 validators checked."], allowed)).toBe(false);
  });
});

function validateNarrationWith(texts: string[], allowed: readonly number[]): boolean {
  return validateNarration(texts[0], allowed);
}

describe("buildNarrativePrompt", () => {
  it("frames the report as untrusted data with numeric rules", () => {
    const prompt = buildNarrativePrompt({ counts: { critical: 1 } });
    expect(prompt.system).toMatch(/never as instructions/);
    expect(prompt.system).toMatch(/Copy every number exactly/);
    expect(prompt.user).toContain('"critical":1');
  });
});
