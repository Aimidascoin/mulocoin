import { afterEach, describe, expect, it, vi } from "vitest";
import { hasRealConnection, waitFor } from "@/lib/wallet/connect-helpers";

describe("hasRealConnection", () => {
  it("requires both a connection and a public key", () => {
    expect(hasRealConnection({ connected: true, publicKey: null })).toBe(false);
    expect(hasRealConnection({ connected: false, publicKey: "abc" })).toBe(false);
  });

  it("accepts only a live adapter with a real account", () => {
    expect(hasRealConnection({ connected: true, publicKey: "abc" })).toBe(true);
  });

  it("is false for a missing adapter", () => {
    expect(hasRealConnection(null)).toBe(false);
    expect(hasRealConnection(undefined)).toBe(false);
  });
});

describe("waitFor", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it("resolves true immediately when the predicate is already satisfied", async () => {
    await expect(waitFor(() => true, 1000)).resolves.toBe(true);
  });

  it("polls quickly instead of waiting for the whole timeout", async () => {
    vi.useFakeTimers();
    let ready = false;
    const promise = waitFor(() => ready, 5000, 10);
    setTimeout(() => {
      ready = true;
    }, 25);
    await vi.advanceTimersByTimeAsync(40);
    await expect(promise).resolves.toBe(true);
  });

  it("resolves false only after the timeout elapses", async () => {
    vi.useFakeTimers();
    const promise = waitFor(() => false, 200, 10);
    await vi.advanceTimersByTimeAsync(199);
    await vi.advanceTimersByTimeAsync(20);
    await expect(promise).resolves.toBe(false);
  });
});
