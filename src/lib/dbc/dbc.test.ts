import { describe, expect, it } from "vitest";
import {
  bpsToNumerator,
  percentToNumerator,
  partnerTradingFeeShareOfTotal,
  partnerFeeSol,
  poolCreationFeeSplit,
  surplusSplit,
  migrationFeeSplit,
  isLpLockRuleMet,
  validateTemplate,
} from "./economics";
import { buildMuloDbcTemplate } from "./template";
import {
  FEE_NUMERATOR_DENOMINATOR,
  MAX_TOTAL_FEE_NUMERATOR,
  SPL_TOKEN,
  DAMM_V1,
  DAMM_V2,
  FEE_MODE_LINEAR,
  COLLECT_QUOTE,
  type DbcTemplate,
} from "./types";

function clone(t: DbcTemplate): DbcTemplate {
  return JSON.parse(JSON.stringify(t)) as DbcTemplate;
}

describe("dbc economics", () => {
  it("converts bps/percent to on-chain fee numerators", () => {
    expect(bpsToNumerator(100)).toBe(10_000_000);
    expect(bpsToNumerator(25)).toBe(2_500_000);
    expect(percentToNumerator(2)).toBe(20_000_000);
    expect(bpsToNumerator(9900)).toBe(990_000_000);
    expect(bpsToNumerator(9900) / FEE_NUMERATOR_DENOMINATOR).toBeCloseTo(0.99);
  });

  it("splits trading fees: 20% protocol, rest split by creator cut", () => {
    const total = 2;
    const creatorCut = 20;
    const partner = partnerTradingFeeShareOfTotal(total, creatorCut);
    expect(partner).toBeCloseTo(total * 0.8 * 0.8);
    expect(partnerFeeSol(50, total, creatorCut)).toBeCloseTo(
      50 * total * 0.8 * 0.8
    );
  });

  it("gives the partner the full non-protocol fee when creator cut is 0", () => {
    expect(partnerTradingFeeShareOfTotal(1, 0)).toBeCloseTo(0.8);
    expect(partnerFeeSol(100, 1, 100)).toBeCloseTo(0);
  });

  it("splits pool creation fees 90/10 partner/protocol", () => {
    expect(poolCreationFeeSplit(0.5)).toEqual({ partner: 0.45, protocol: 0.05 });
  });

  it("allocates surplus: 80% partner+creator by creator cut, 20% protocol", () => {
    const s = surplusSplit(10, 10);
    expect(s.partner).toBeCloseTo(10 * 0.8 * 0.9);
    expect(s.creator).toBeCloseTo(10 * 0.8 * 0.1);
    expect(s.protocol).toBeCloseTo(2);
  });

  it("splits migration fees between partner and creator", () => {
    const m = migrationFeeSplit(0.1, 50);
    expect(m).toEqual({ partner: 0.05, creator: 0.05 });
  });

  it("enforces the 10% LP lock rule per migration target", () => {
    const t = buildMuloDbcTemplate();
    expect(isLpLockRuleMet(t, DAMM_V1)).toBe(true);
    const weak = clone(t);
    weak.liquidity.partnerPermanentLockedPercentage = 0;
    weak.liquidity.creatorPermanentLockedPercentage = 0;
    expect(isLpLockRuleMet(weak, DAMM_V1)).toBe(false);
    expect(isLpLockRuleMet(weak, 1)).toBe(false);
    weak.liquidity.creatorPermanentLockedPercentage = 10;
    expect(isLpLockRuleMet(weak, 1)).toBe(true);
  });
});

describe("dbc default template", () => {
  const t = buildMuloDbcTemplate();

  it("validates cleanly", () => {
    expect(validateTemplate(t)).toBeNull();
  });

  it("uses a 10 SOL threshold, SPL + DAMM v2 (SDK blocks new v1 configs)", () => {
    expect(t.migrationQuoteThresholdSol).toBe(10);
    expect(t.tokenType).toBe(SPL_TOKEN);
    expect(t.migrationTarget).toBe(DAMM_V2);
    expect(t.quoteMint).toBe("So11111111111111111111111111111111111111112");
  });

  it("stays within fee caps", () => {
    const maxNum = bpsToNumerator(Math.max(t.fee.startingFeeBps, t.fee.endingFeeBps));
    expect(maxNum).toBeLessThanOrEqual(MAX_TOTAL_FEE_NUMERATOR);
  });

  it("rejects an invalid liquidity distribution", () => {
    const bad = clone(t);
    bad.liquidity.partnerPercentage = 50;
    expect(validateTemplate(bad)).toContain("100%");
  });

  it("rejects a zero creation fee out of the allowed range", () => {
    const bad = clone(t);
    bad.poolCreationFeeSol = 0.0005;
    expect(validateTemplate(bad)).toContain("0.001..100");
  });

  it("enforces the migration-fee rule (no creator fee when migration fee is 0)", () => {
    const bad = clone(t);
    bad.migrationFeePercentage = 0;
    bad.creatorMigrationFeePercentage = 50;
    expect(validateTemplate(bad)).toContain("migration fee");
    bad.creatorMigrationFeePercentage = 0;
    expect(validateTemplate(bad)).toBeNull();
  });

  it("keeps documented defaults intact", () => {
    expect(t.fee.mode).toBe(FEE_MODE_LINEAR);
    expect(t.fee.startingFeeBps).toBe(200);
    expect(t.fee.endingFeeBps).toBe(25);
    expect(t.fee.dynamicFeeEnabled).toBe(true);
    expect(t.collectFeeMode).toBe(COLLECT_QUOTE);
    expect(t.creatorTradingFeePercentage).toBe(5);
    expect(t.poolCreationFeeSol).toBe(0.5);
  });
});