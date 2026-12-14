import { describe, expect, it } from "vitest";

import {
  buildDiscordAlertPayload,
  isDiscordDeliverableLevel,
  isDiscordWebhookUrl,
  selectDigestAlerts,
} from "./delivery";

describe("isDiscordWebhookUrl", () => {
  it("accepts genuine Discord webhook URLs", () => {
    expect(
      isDiscordWebhookUrl(
        "https://discord.com/api/webhooks/123456789012345678/AbC_dEf-1234567890AbC_dEf-1234567890AbC_dEf-1234567890AbC_dEf-12"
      )
    ).toBe(true);
    expect(
      isDiscordWebhookUrl("https://discordapp.com/api/webhooks/123/token_part")
    ).toBe(true);
    expect(
      isDiscordWebhookUrl("https://canary.discord.com/api/webhooks/123/token_part")
    ).toBe(true);
  });

  it("rejects lookalikes and other shapes", () => {
    expect(isDiscordWebhookUrl("http://discord.com/api/webhooks/123/token")).toBe(false);
    expect(isDiscordWebhookUrl("https://discord.com/api/webhooks/abc/token")).toBe(false);
    expect(isDiscordWebhookUrl("https://discord.com/api/webhooks/123/")).toBe(false);
    expect(isDiscordWebhookUrl("https://example.com/api/webhooks/123/token")).toBe(false);
    expect(isDiscordWebhookUrl("https://discord.com.evil.com/api/webhooks/123/token")).toBe(false);
    expect(isDiscordWebhookUrl("")).toBe(false);
  });
});

describe("isDiscordDeliverableLevel", () => {
  it("only critical and warning are delivered off-panel", () => {
    expect(isDiscordDeliverableLevel("CRITICAL")).toBe(true);
    expect(isDiscordDeliverableLevel("WARNING")).toBe(true);
    expect(isDiscordDeliverableLevel("INFORMATION")).toBe(false);
  });
});

describe("selectDigestAlerts", () => {
  const base = { votePubkey: "VoteA", type: "SCORE_DROP", timestamp: 1000 };
  const alerts = [
    { ...base, level: "CRITICAL", message: "recent critical" },
    { ...base, level: "INFORMATION", message: "recent info" },
    { ...base, level: "WARNING", message: "old warning", timestamp: 100 },
    { ...base, level: "WARNING", message: "other validator", votePubkey: "VoteB" },
  ];

  it("keeps only recent deliverable alerts for watched validators", () => {
    const picked = selectDigestAlerts(alerts, ["VoteA"], 500);
    expect(picked.map((a) => a.message)).toEqual(["recent critical"]);
  });

  it("returns empty for an empty watchlist", () => {
    expect(selectDigestAlerts(alerts, [], 0)).toEqual([]);
  });
});

describe("buildDiscordAlertPayload", () => {
  const alert = {
    level: "CRITICAL",
    type: "DELINQUENT",
    message: "Validator X is delinquent",
    votePubkey: "VoteX",
    timestamp: 1,
  };

  it("formats lines and disables all mentions", () => {
    const payload = buildDiscordAlertPayload([alert]);
    expect(payload.content).toBe("[CRITICAL] Validator X is delinquent");
    expect(payload.allowed_mentions).toEqual({ parse: [] });
  });

  it("truncates content to Discord's 2000 char limit", () => {
    const long = { ...alert, message: "x".repeat(3000) };
    const payload = buildDiscordAlertPayload([long]);
    expect(payload.content.length).toBe(2000);
    expect(payload.content.endsWith("…")).toBe(true);
  });
});
