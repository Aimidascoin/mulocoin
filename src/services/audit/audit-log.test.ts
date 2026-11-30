import os from "node:os";
import path from "node:path";
import { promises as fs } from "node:fs";
import { beforeEach, describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({ configured: false, callCount: 0 }));

vi.mock("@/lib/redis-rest", () => ({
  redisConfigured: () => state.configured,
  redisCommand: async () => {
    state.callCount += 1;
    return [];
  },
}));

process.env.MULO_AUDIT_LOG = path.join(
  os.tmpdir(),
  `mulo-audit-test-${process.pid}.json`
);

const { recordAudit, readAudit } = await import("./audit-log");

describe("admin audit log", () => {
  beforeEach(async () => {
    await fs.rm(process.env.MULO_AUDIT_LOG as string, { force: true });
    state.configured = false;
    state.callCount = 0;
  });

  it("records successes and denials, newest first", async () => {
    await recordAudit({ action: "admin.dashboard", actor: "WalletA", status: "success" });
    await recordAudit({
      action: "admin.dashboard",
      actor: "WalletB",
      status: "denied",
      detail: "bad signature",
    });

    const entries = await readAudit(10);
    expect(entries).toHaveLength(2);
    expect(entries[0]).toMatchObject({
      action: "admin.dashboard",
      actor: "WalletB",
      status: "denied",
      detail: "bad signature",
    });
    expect(entries[1].status).toBe("success");
  });

  it("captures the client IP and user agent from the request", async () => {
    const request = new Request("https://example.com/api/admin/dashboard", {
      headers: {
        "x-forwarded-for": "203.0.113.9, 10.0.0.1",
        "user-agent": "test-agent",
      },
    });
    await recordAudit({
      action: "admin.config",
      actor: "WalletA",
      status: "success",
      request,
    });

    const [entry] = await readAudit(1);
    expect(entry.ip).toBe("203.0.113.9");
    expect(entry.userAgent).toBe("test-agent");
  });

  it("uses the Redis backend when configured", async () => {
    state.configured = true;
    await recordAudit({ action: "ai.admin", actor: "WalletA", status: "success" });
    expect(state.callCount).toBeGreaterThan(0);
    expect(await readAudit(5)).toEqual([]);
  });
});
