import { describe, expect, it } from "vitest";
import { buildMuloManifest, type ManifestInput } from "./build";
import type { TrustPack } from "@/types";

const FULL_TRUST: TrustPack = {
  status: "ready",
  mintAuthority: null,
  freezeAuthority: null,
  creator: {
    wallet: "7GtSarEHjTJ6RC7L2bYfkNr5SXMBy98Kp7fr971apEPG",
    holdingPct: 4.21,
    balanceMulo: 42_100_000,
  },
  nonPoolConcentrationPct: 18.64,
  rugcheck: {
    fetched: true,
    score100: 78,
    risks: [
      { name: "Mint authority", level: "warn", value: 1 },
    ],
    lpLockedPct: null,
    url: "https://rugcheck.xyz/tokens/CrW8SUAiL7hvCTkKL4esWyTE5XiqANZZo5sW3GXQpump",
  },
  lastVerifiedAt: 1_700_000_000_000,
};

function input(overrides: Partial<ManifestInput> = {}): ManifestInput {
  return {
    trust: FULL_TRUST,
    curve: {
      status: "ready",
      currentSol: 42.5,
      targetSol: 85,
      progressPct: 50,
      source: "pumpfun",
    },
    supply: {
      totalSupply: 1_000_000_000,
      circulatingSupply: 457_500_000,
      lockedInCurve: 542_500_000,
      burned: 0,
      symbol: "MULO",
      mint: "CrW8SUAiL7hvCTkKL4esWyTE5XiqANZZo5sW3GXQpump",
    },
    ...overrides,
  };
}

describe("buildMuloManifest", () => {
  it("emits a stable v1 schema shape with all nine checks in order", () => {
    const manifest = buildMuloManifest(input(), new Date("2026-09-15T00:00:00.000Z"));

    expect(manifest.formatVersion).toBe(1);
    expect(manifest.type).toBe("mulo_trust_manifest");
    expect(manifest.generatedAt).toBe("2026-09-15T00:00:00.000Z");
    expect(manifest.$schema).toBe("https://www.mulocoin.online/manifest.schema.json");

    expect(manifest.checks.map((c) => c.id)).toEqual([
      "rugcheck",
      "mint_authority",
      "freeze_authority",
      "top_holder_concentration",
      "creator_holdings",
      "bonding_curve_liquidity",
      "circulating_supply",
      "launch_model",
      "token_standard",
    ]);

    expect(manifest.summary).toEqual({
      passed: 9,
      pending: 0,
      failed: 0,
      unavailable: 0,
      total: 9,
    });

    expect(manifest.token.mint).toBe("CrW8SUAiL7hvCTkKL4esWyTE5XiqANZZo5sW3GXQpump");
    expect(manifest.token.links.verify).toBe("https://www.mulocoin.online/verify");
  });

  it("flags pending when live data is absent, unavailable when the pack is missing", () => {
    const pending = buildMuloManifest(
      input({ supply: null, curve: { status: "unavailable", currentSol: null, targetSol: 85, progressPct: null, source: "none" } })
    );

    const supplyCheck = pending.checks.find((c) => c.id === "circulating_supply")!;
    const curveCheck = pending.checks.find((c) => c.id === "bonding_curve_liquidity")!;
    expect(supplyCheck.status).toBe("unavailable");
    expect(curveCheck.status).toBe("unavailable");

    const unavailable = buildMuloManifest(input({ trust: null }), new Date());
    expect(unavailable.checks.find((c) => c.id === "rugcheck")!.status).toBe(
      "unavailable"
    );
    expect(unavailable.checks.find((c) => c.id === "mint_authority")!.status).toBe(
      "unavailable"
    );
  });

  it("marks a set authority as fail", () => {
    const manifest = buildMuloManifest(
      input({
        trust: { ...FULL_TRUST, mintAuthority: "SomeMintAuthAddress", freezeAuthority: null },
      })
    );
    const mint = manifest.checks.find((c) => c.id === "mint_authority")!;
    expect(mint.status).toBe("fail");
    expect(manifest.summary.failed).toBe(1);
  });

  it("includes machine-level evidence and proof sources", () => {
    const manifest = buildMuloManifest(input());
    const rug = manifest.checks.find((c) => c.id === "rugcheck")!;
    expect(rug.evidence).toMatchObject({ score100: 78, riskCount: 1 });
    expect(rug.sources[0]).toEqual({
      name: "RugCheck",
      url: "https://rugcheck.xyz/tokens/CrW8SUAiL7hvCTkKL4esWyTE5XiqANZZo5sW3GXQpump",
    });

    const creator = manifest.checks.find((c) => c.id === "creator_holdings")!;
    expect(creator.evidence).toMatchObject({ holdingPct: 4.21 });
  });
});