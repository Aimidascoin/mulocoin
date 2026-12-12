import { describe, expect, it } from "vitest";

import {
  diffWatchlist,
  filterWatchlistAlerts,
  normalizeWatchlist,
  toggleWatchlist,
  WATCHLIST_MAX,
} from "./watchlist";

const A = "VoteA11111111111111111111111111111111111111";
const B = "VoteB22222222222222222222222222222222222222";
const C = "VoteC33333333333333333333333333333333333333";

describe("normalizeWatchlist", () => {
  it("keeps valid pubkeys, trims, and dedupes", () => {
    expect(normalizeWatchlist([`  ${A} `, B, A])).toEqual([A, B]);
  });

  it("drops invalid entries and non-strings", () => {
    expect(normalizeWatchlist(["short", 42, null, "", B])).toEqual([B]);
  });

  it("returns empty for non-array input", () => {
    expect(normalizeWatchlist(undefined)).toEqual([]);
    expect(normalizeWatchlist({ A })).toEqual([]);
    expect(normalizeWatchlist("nope")).toEqual([]);
  });

  it("caps at WATCHLIST_MAX entries", () => {
    // Digit->letter map over a base58-safe alphabet (no 0/O/I/l).
    const digits = "ABCDEFGHJK";
    const many = Array.from({ length: WATCHLIST_MAX + 5 }, (_, i) =>
      `${A.slice(0, 40)}${String(i)
        .split("")
        .map((d) => digits[Number(d)])
        .join("")
        .padStart(4, "A")}`
    );
    expect(normalizeWatchlist(many)).toHaveLength(WATCHLIST_MAX);
  });
});

describe("toggleWatchlist", () => {
  it("adds when absent and removes when present", () => {
    expect(toggleWatchlist([A], B)).toEqual([A, B]);
    expect(toggleWatchlist([A, B], A)).toEqual([B]);
  });

  it("ignores invalid pubkeys", () => {
    expect(toggleWatchlist([A], "not-a-pubkey")).toEqual([A]);
  });
});

describe("diffWatchlist", () => {
  it("reports additions and removals", () => {
    expect(diffWatchlist([A, B], [B, C])).toEqual({ added: [C], removed: [A] });
    expect(diffWatchlist([], [A])).toEqual({ added: [A], removed: [] });
    expect(diffWatchlist([A], [])).toEqual({ added: [], removed: [A] });
    expect(diffWatchlist([A], [A])).toEqual({ added: [], removed: [] });
  });
});

describe("filterWatchlistAlerts", () => {
  const alerts = [
    { votePubkey: A, message: "a" },
    { votePubkey: B, message: "b" },
    { votePubkey: C, message: "c" },
  ];

  it("keeps only alerts for watched validators", () => {
    expect(filterWatchlistAlerts(alerts, [A, C]).map((a) => a.message)).toEqual([
      "a",
      "c",
    ]);
  });

  it("returns empty for an empty watchlist", () => {
    expect(filterWatchlistAlerts(alerts, [])).toEqual([]);
  });
});
