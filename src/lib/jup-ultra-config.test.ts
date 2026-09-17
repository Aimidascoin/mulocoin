import { describe, it, expect, vi, afterEach } from "vitest";
import {
  getJupiterUltraConfig,
  invalidateJupiterUltraConfig,
} from "@/lib/jup-ultra-config";

const ORIGINAL_ENV = process.env;

function setEnv(partial: Record<string, string | undefined>): void {
  process.env = { ...ORIGINAL_ENV };
  for (const [key, value] of Object.entries(partial)) {
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
  invalidateJupiterUltraConfig();
}

const REFERRAL_OK = "3dzdba61RMTXyjLmSHuwk3BNTVZxinEhpjzUiimHyp5X";

describe("Jupiter Ultra config", () => {
  afterEach(() => {
    process.env = ORIGINAL_ENV;
    invalidateJupiterUltraConfig();
    vi.restoreAllMocks();
  });

  it("is inert (not enabled) by default", () => {
    setEnv({});
    const config = getJupiterUltraConfig();
    expect(config.enabled).toBe(false);
    expect(config.configured).toBe(false);
  });

  it("is configured and enabled when all vars are present", () => {
    setEnv({
      JUPITER_ULTRA_ENABLED: "1",
      JUPITER_ULTRA_API_KEY: "jup_test_key_abc",
      JUPITER_ULTRA_REFERRAL_ACCOUNT: REFERRAL_OK,
      JUPITER_ULTRA_REFERRAL_FEE_BPS: "100",
    });
    const config = getJupiterUltraConfig();
    expect(config.enabled).toBe(true);
    expect(config.configured).toBe(true);
    expect(config.apiKeyMissing).toBe(false);
    expect(config.referralAccountMissing).toBe(false);
    expect(config.referralAccount).toBe(REFERRAL_OK);
    expect(config.referralFeeBps).toBe(100);
    expect(config.takerFeeBps).toBe(100);
  });

  it("flags a missing API key as unconfigured", () => {
    setEnv({
      JUPITER_ULTRA_ENABLED: "1",
      JUPITER_ULTRA_REFERRAL_ACCOUNT: REFERRAL_OK,
    });
    const config = getJupiterUltraConfig();
    expect(config.enabled).toBe(true);
    expect(config.configured).toBe(false);
    expect(config.apiKeyMissing).toBe(true);
  });

  it("flags an invalid referral account as unconfigured", () => {
    setEnv({
      JUPITER_ULTRA_ENABLED: "1",
      JUPITER_ULTRA_API_KEY: "jup_test_key_abc",
      JUPITER_ULTRA_REFERRAL_ACCOUNT: "not-a-pubkey",
    });
    const config = getJupiterUltraConfig();
    expect(config.configured).toBe(false);
    expect(config.referralAccountMissing).toBe(true);
  });

  it("clamps referral fee into the 50-255 bps range", () => {
    setEnv({
      JUPITER_ULTRA_ENABLED: "1",
      JUPITER_ULTRA_API_KEY: "jup_test_key_abc",
      JUPITER_ULTRA_REFERRAL_ACCOUNT: REFERRAL_OK,
      JUPITER_ULTRA_REFERRAL_FEE_BPS: "9999",
    });
    expect(getJupiterUltraConfig().referralFeeBps).toBe(255);

    setEnv({
      JUPITER_ULTRA_ENABLED: "1",
      JUPITER_ULTRA_API_KEY: "jup_test_key_abc",
      JUPITER_ULTRA_REFERRAL_ACCOUNT: REFERRAL_OK,
      JUPITER_ULTRA_REFERRAL_FEE_BPS: "1",
    });
    expect(getJupiterUltraConfig().referralFeeBps).toBe(50);

    setEnv({
      JUPITER_ULTRA_ENABLED: "1",
      JUPITER_ULTRA_API_KEY: "jup_test_key_abc",
      JUPITER_ULTRA_REFERRAL_ACCOUNT: REFERRAL_OK,
      JUPITER_ULTRA_REFERRAL_FEE_BPS: "0",
    });
    expect(getJupiterUltraConfig().referralFeeBps).toBe(50);
  });

  it("defaults to 50 bps when fee is unparseable", () => {
    setEnv({
      JUPITER_ULTRA_ENABLED: "1",
      JUPITER_ULTRA_API_KEY: "jup_test_key_abc",
      JUPITER_ULTRA_REFERRAL_ACCOUNT: REFERRAL_OK,
      JUPITER_ULTRA_REFERRAL_FEE_BPS: "banana",
    });
    expect(getJupiterUltraConfig().referralFeeBps).toBe(50);
  });
});