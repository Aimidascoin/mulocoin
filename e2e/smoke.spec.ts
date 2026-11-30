import { expect, test } from "@playwright/test";

/** Public pages that must render without secrets or a wallet. */
const PUBLIC_PAGES = [
  "/",
  "/staking",
  "/trade",
  "/learn",
  "/verify",
  "/proof",
  "/rewards",
  "/faq",
  "/learn/what-is-mulocoin",
  "/learn/how-to-buy-mulo",
  "/learn/solana-bonding-curve-explained",
  "/learn/pumpfun-graduation-pumpswap",
  "/learn/how-to-check-token-safety",
];

test("home page renders with the expected title", async ({ page }) => {
  await page.goto("/", { waitUntil: "domcontentloaded", timeout: 60_000 });
  await expect(page).toHaveTitle(/MuloCoin/);
  await expect(page.locator("body")).not.toBeEmpty();
});

for (const path of PUBLIC_PAGES) {
  test(`${path} loads without an uncaught page error`, async ({ page }) => {
    // These pages poll live mainnet data. Wait for the DOM only, not for every
    // third-party request to finish, so a slow RPC cannot fail a smoke test.
    test.setTimeout(90_000);
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    const response = await page.goto(path, {
      waitUntil: "domcontentloaded",
      timeout: 60_000,
    });
    expect(response?.ok()).toBe(true);
    expect(errors).toEqual([]);
  });
}

test("/api/health returns a structured health report", async ({ request }) => {
  const response = await request.get("/api/health");
  expect(response.ok()).toBe(true);
  const body = await response.json();
  expect(body.success).toBe(true);
  expect(["ok", "degraded"]).toContain(body.data.status);
  expect(body.data.checks.length).toBeGreaterThan(0);
  expect(body.data.observability.logFormat).toBe("json");
});

test("delegation prepare refuses an invalid request before any RPC read", async ({
  request,
}) => {
  const response = await request.post("/api/staking/delegate/prepare", {
    data: {
      votePubkey: "not-a-key",
      wallet: "not-a-key",
      stakeAccountPubkey: "not-a-key",
      amountSol: 1,
      network: "devnet",
    },
  });
  expect(response.status()).toBe(400);
  const body = await response.json();
  expect(body.success).toBe(false);
});

test("public API responses carry rate-limit headers", async ({ request }) => {
  const response = await request.get("/api/market");
  // A rate-limited response (429) still carries the headers.
  expect(response.headers()["x-ratelimit-limit"]).toBeDefined();
  expect(response.headers()["x-ratelimit-remaining"]).toBeDefined();
});
