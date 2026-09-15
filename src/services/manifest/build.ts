import { MULOCOIN } from "@/lib/mulocoin";
import { formatCompact, formatNumber } from "@/lib/formatting";
import type {
  ManifestCheck,
  ManifestCheckStatus,
  ManifestSource,
  MuloTrustManifest,
} from "@/types/manifest";
import type { BondingCurveState } from "@/types";
import type { TrustPack } from "@/types";

export interface ManifestInput {
  trust: TrustPack | null;
  curve: BondingCurveState | null;
  supply: {
    totalSupply: number;
    circulatingSupply: number;
    lockedInCurve: number;
    burned: number;
    symbol: string;
    mint: string;
  } | null;
}

const BASE = "https://www.mulocoin.online";

function source(name: string, url: string): ManifestSource[] {
  return [{ name, url }];
}

function statusFrom(
  ready: boolean,
  present: boolean
): ManifestCheckStatus {
  if (!ready) return "unavailable";
  return present ? "pass" : "pending";
}

function authorityStatus(
  ready: boolean,
  value: string | null | undefined
): ManifestCheckStatus {
  if (!ready) return "unavailable";
  if (value === null) return "pass";
  if (typeof value === "string") return "fail";
  return "pending";
}

export function buildMuloManifest(
  input: ManifestInput,
  now: Date = new Date()
): MuloTrustManifest {
  const { trust, curve, supply } = input;

  const rc = trust?.rugcheck ?? null;
  const creatorPct = trust?.creator?.holdingPct ?? null;
  const concentration = trust?.nonPoolConcentrationPct ?? null;
  const trustReady = trust !== null;

  const checksUnsorted: ManifestCheck[] = [];

  checksUnsorted.push({
    id: "rugcheck",
    label: "RugCheck Risk Scan",
    status: statusFrom(trustReady, rc?.score100 !== undefined),
    value:
      rc?.score100 === null || rc?.score100 === undefined
        ? "Awaiting scan"
        : `${rc.score100}/100 · ${
            Array.isArray(rc.risks) ? rc.risks.length : 0
          } risks flagged`,
    evidence: rc
      ? {
          score100: rc.score100,
          riskCount: Array.isArray(rc.risks) ? rc.risks.length : 0,
          lpLockedPct: rc.lpLockedPct,
          risks: Array.isArray(rc.risks)
            ? rc.risks.map((r) => ({ name: r.name, level: r.level }))
            : [],
        }
      : null,
    sources: rc?.url
      ? source("RugCheck", rc.url)
      : source("RugCheck", `https://rugcheck.xyz/tokens/${MULOCOIN.mint}`),
  });

  checksUnsorted.push({
    id: "mint_authority",
    label: "Mint Authority",
    status: authorityStatus(trustReady, trust?.mintAuthority),
    value:
      trust?.mintAuthority === null
        ? "Renounced — no one can mint"
        : trust?.mintAuthority
          ? "Mint authority is SET — additional supply can be created"
          : "Awaiting on-chain data",
    evidence: { mintAuthority: trust?.mintAuthority ?? null },
    sources: source("Solscan", `https://solscan.io/token/${MULOCOIN.mint}`),
  });

  checksUnsorted.push({
    id: "freeze_authority",
    label: "Freeze Authority",
    status: authorityStatus(trustReady, trust?.freezeAuthority),
    value:
      trust?.freezeAuthority === null
        ? "Not set — no one can freeze"
        : trust?.freezeAuthority
          ? "Freeze authority is SET — the owner can freeze transfers"
          : "Awaiting on-chain data",
    evidence: { freezeAuthority: trust?.freezeAuthority ?? null },
    sources: source("Solscan", `https://solscan.io/token/${MULOCOIN.mint}`),
  });

  checksUnsorted.push({
    id: "top_holder_concentration",
    label: "Top-Holder Concentration",
    status: statusFrom(trustReady, concentration !== null),
    value:
      concentration === null
        ? "Awaiting holder data"
        : `${formatNumber(concentration, 2)}% of supply outside protocol pools`,
    evidence: { nonPoolConcentrationPct: concentration },
    sources: source(
      "BubbleMaps",
      `https://bubblemaps.io/solana/token/${MULOCOIN.mint}`
    ),
  });

  checksUnsorted.push({
    id: "creator_holdings",
    label: "Creator Holdings",
    status: statusFrom(trustReady, creatorPct !== null),
    value:
      creatorPct === null
        ? "Awaiting holder data"
        : `${formatNumber(creatorPct, 2)}% of total supply`,
    evidence: {
      wallet: trust?.creator?.wallet ?? null,
      holdingPct: creatorPct,
      balanceMulo: trust?.creator?.balanceMulo ?? null,
    },
    sources: source(
      "Solscan",
      `https://solscan.io/account/${MULOCOIN.creatorWallet}`
    ),
  });

  const curveReady = curve !== null && curve.status === "ready";
  const curvePresent = curve?.progressPct !== null && curve?.progressPct !== undefined;
  checksUnsorted.push({
    id: "bonding_curve_liquidity",
    label: "Bonding Curve Liquidity",
    status: statusFrom(curveReady, curvePresent),
    value:
      !curveReady || curve?.currentSol === null || curve?.currentSol === undefined
        ? "Awaiting curve data"
        : `${formatNumber(curve.currentSol, 2)} SOL / ${formatNumber(
            curve.targetSol,
            0
          )} SOL target · ${formatNumber(curve.progressPct, 1)}%`,
    evidence: {
      currentSol: curveReady ? curve.currentSol : null,
      targetSol: curve?.targetSol ?? MULOCOIN.graduationTargetSol,
      progressPct: curveReady ? curve.progressPct : null,
      source: curve?.source ?? null,
    },
    sources: source("Pump.fun", `https://pump.fun/coin/${MULOCOIN.mint}`),
  });

  checksUnsorted.push({
    id: "circulating_supply",
    label: "Circulating Supply",
    status: statusFrom(supply !== null, supply?.circulatingSupply !== undefined),
    value:
      supply === null
        ? "Awaiting supply data"
        : `${formatCompact(supply.circulatingSupply)} ${supply.symbol} in circulation · ${formatCompact(
            supply.lockedInCurve
          )} curve-locked`,
    evidence: supply
      ? {
          totalSupply: supply.totalSupply,
          circulatingSupply: supply.circulatingSupply,
          lockedInCurve: supply.lockedInCurve,
          burned: supply.burned,
        }
      : null,
    sources: source("Solscan", `https://solscan.io/token/${MULOCOIN.mint}`),
  });

  checksUnsorted.push({
    id: "launch_model",
    label: "Launch Model",
    status: "pass",
    value: "Fair launch — no presale, no team allocation, no vesting",
    evidence: { presale: "none", teamAllocationPct: 0, vesting: "none" },
    sources: source("Tokenomics", `${BASE}/tokenomics`),
  });

  checksUnsorted.push({
    id: "token_standard",
    label: "Token Standard",
    status: "pass",
    value: "Token-2022 (Token Extensions Program) on Solana",
    evidence: { standard: "Token-2022", chain: "Solana" },
    sources: source(
      "Chain explorer",
      `https://explorer.solana.com/address/${MULOCOIN.mint}`
    ),
  });

  const byId = new Map(checksUnsorted.map((c) => [c.id, c]));
  const ORDER: ManifestCheck["id"][] = [
    "rugcheck",
    "mint_authority",
    "freeze_authority",
    "top_holder_concentration",
    "creator_holdings",
    "bonding_curve_liquidity",
    "circulating_supply",
    "launch_model",
    "token_standard",
  ];
  const checks = ORDER.map((id) => byId.get(id)).filter(
    (c): c is ManifestCheck => c !== undefined
  );

  const count = (s: ManifestCheckStatus) =>
    checks.filter((c) => c.status === s).length;

  return {
    $schema: `${BASE}/manifest.schema.json`,
    formatVersion: 1,
    type: "mulo_trust_manifest",
    generatedAt: now.toISOString(),
    token: {
      name: MULOCOIN.name,
      symbol: MULOCOIN.symbol,
      ticker: MULOCOIN.ticker,
      mint: MULOCOIN.mint,
      standard: "Token-2022",
      decimals: MULOCOIN.decimals,
      totalSupply: MULOCOIN.totalSupply,
      creatorWallet: MULOCOIN.creatorWallet,
      graduationTargetSol: MULOCOIN.graduationTargetSol,
      links: {
        verify: `${BASE}/verify`,
        trade: `${BASE}/trade`,
        receipt: `${BASE}/trust-receipt`,
        tokenomics: `${BASE}/tokenomics`,
        rugcheck: `https://rugcheck.xyz/tokens/${MULOCOIN.mint}`,
        solscan: `https://solscan.io/token/${MULOCOIN.mint}`,
        explorer: `https://explorer.solana.com/address/${MULOCOIN.mint}`,
        bubblemaps: `https://bubblemaps.io/solana/token/${MULOCOIN.mint}`,
        pumpfun: `https://pump.fun/coin/${MULOCOIN.mint}`,
      },
    },
    checks,
    summary: {
      passed: count("pass"),
      pending: count("pending"),
      failed: count("fail"),
      unavailable: count("unavailable"),
      total: checks.length,
    },
    generatedBy: "MuloCoin dashboard",
  };
}