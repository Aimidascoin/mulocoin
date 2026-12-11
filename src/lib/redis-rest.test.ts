import { describe, expect, it } from "vitest";

import { resolveRedisConfig } from "./redis-rest";

const UPSTASH = {
  UPSTASH_REDIS_REST_URL: "https://upstash.example.upstash.io",
  UPSTASH_REDIS_REST_TOKEN: "upstash-token",
};

const KV = {
  KV_REST_API_URL: "https://kv.example.upstash.io",
  KV_REST_API_TOKEN: "kv-token",
};

describe("resolveRedisConfig", () => {
  it("uses the UPSTASH pair when complete", () => {
    expect(resolveRedisConfig({ ...UPSTASH })).toEqual({
      base: "https://upstash.example.upstash.io",
      token: "upstash-token",
    });
  });

  it("falls back to the KV pair when only the UPSTASH URL is set", () => {
    // Production state after a Marketplace install plus a manual URL add:
    // UPSTASH_REDIS_REST_TOKEN missing, KV pair complete.
    expect(
      resolveRedisConfig({ UPSTASH_REDIS_REST_URL: UPSTASH.UPSTASH_REDIS_REST_URL, ...KV })
    ).toEqual({
      base: "https://kv.example.upstash.io",
      token: "kv-token",
    });
  });

  it("prefers the UPSTASH pair when both pairs are complete", () => {
    expect(resolveRedisConfig({ ...UPSTASH, ...KV })).toEqual({
      base: "https://upstash.example.upstash.io",
      token: "upstash-token",
    });
  });

  it("never mixes a URL and token from different sources", () => {
    expect(
      resolveRedisConfig({
        UPSTASH_REDIS_REST_URL: UPSTASH.UPSTASH_REDIS_REST_URL,
        KV_REST_API_TOKEN: KV.KV_REST_API_TOKEN,
      })
    ).toBeNull();
  });

  it("ignores the read-only KV token (it cannot write)", () => {
    expect(
      resolveRedisConfig({
        KV_REST_API_URL: KV.KV_REST_API_URL,
        KV_REST_API_READ_ONLY_TOKEN: "read-only-token",
      })
    ).toBeNull();
  });

  it("trims whitespace and trailing slashes", () => {
    expect(
      resolveRedisConfig({
        UPSTASH_REDIS_REST_URL: "  https://upstash.example.upstash.io///  ",
        UPSTASH_REDIS_REST_TOKEN: "  upstash-token  ",
      })
    ).toEqual({
      base: "https://upstash.example.upstash.io",
      token: "upstash-token",
    });
  });

  it("returns null when nothing is configured", () => {
    expect(resolveRedisConfig({})).toBeNull();
    expect(
      resolveRedisConfig({ UPSTASH_REDIS_REST_URL: " ", UPSTASH_REDIS_REST_TOKEN: "" })
    ).toBeNull();
  });
});
