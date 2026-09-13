import { NextResponse } from "next/server";
import { PublicKey } from "@solana/web3.js";
import { MULOCOIN, MULO_INTEGER_SUPPLY } from "@/lib/mulocoin";
import { CREATOR_WALLET } from "@/lib/constants";
import { getServerConnection } from "@/services/solana/server";
import { bondingCurvePda } from "@/lib/trading/pumpfun/constants";
import { fromBaseUnits } from "@/lib/formatting";
import type { RugCheckRisk, RugCheckSummary, TrustPack } from "@/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const RUGCHECK_BASE = "https://api.rugcheck.xyz/v1/tokens";

interface RugCheckSummaryResponse {
  score?: number | null;
  score_normalised?: number | null;
  risks?: Array<{
    name?: string;
    level?: string;
    value?: number;
    description?: string;
  }>;
  lpLockedPct?: number | null;
}

function mapRiskLevel(level: string | undefined): RugCheckRisk["level"] {
  switch (level) {
    case "danger":
      return "danger";
    case "warn":
      return "warn";
    case "info":
      return "info";
    default:
      return "unknown";
  }
}

async function fetchRugCheckSummary(): Promise<RugCheckSummary | null> {
  try {
    const res = await fetch(
      `${RUGCHECK_BASE}/${MULOCOIN.mint}/report/summary`,
      { cache: "no-store", signal: AbortSignal.timeout(15_000) }
    );
    if (!res.ok) return null;
    const json = (await res.json()) as RugCheckSummaryResponse;
    const normalised = json.score_normalised ?? json.score;
    const risks: RugCheckRisk[] = Array.isArray(json.risks)
      ? json.risks.map((r) => ({
          name: r.name ?? "Risk",
          level: mapRiskLevel(r.level),
          value: r.value,
          description: r.description,
        }))
      : [];
    const lpLockedPct =
      typeof json.lpLockedPct === "number" && json.lpLockedPct > 0
        ? json.lpLockedPct
        : null;
    return {
      fetched: true,
      score100:
        normalised === null || normalised === undefined || Number.isNaN(normalised)
          ? null
          : Math.min(Math.max(Math.round(normalised * 100), 0), 100),
      risks,
      lpLockedPct,
      url: `https://rugcheck.xyz/tokens/${MULOCOIN.mint}`,
    };
  } catch (err) {
    console.error(
      "RugCheck summary fetch failed:",
      err instanceof Error ? err.message : String(err)
    );
    return null;
  }
}

export async function GET() {
  const connection = getServerConnection();
  const mint = new PublicKey(MULOCOIN.mint);
  const curvePda = bondingCurvePda(mint).toBase58();
  const totalBaseSupply = Number(MULO_INTEGER_SUPPLY);

  let mintAuthority: string | null = null;
  let freezeAuthority: string | null = null;

  try {
    const accountInfo = await connection.getParsedAccountInfo(mint);
    const parsed = accountInfo.value
      ? (
          accountInfo.value.data as {
            parsed?: { info?: { mintAuthority?: string; freezeAuthority?: string } };
          }
        ).parsed
      : undefined;
    mintAuthority = parsed?.info?.mintAuthority ?? null;
    freezeAuthority = parsed?.info?.freezeAuthority ?? null;
  } catch (err) {
    console.error(
      "Mint authority fetch failed:",
      err instanceof Error ? err.message : String(err)
    );
  }

  let creator: TrustPack["creator"] = null;
  let top10ConcentrationPct: number | null = null;

  try {
    const { value } = await connection.getTokenLargestAccounts(mint);

    const accountsWithOwner: { amountBase: number; owner: string }[] = [];
    for (const account of value) {
      const balanceBase = Number(account.amount);
      let owner: string | null = null;
      try {
        const info = await connection.getParsedAccountInfo(account.address);
        const parsed = info.value
          ? (info.value.data as { parsed?: { info?: { owner?: string } } })
              .parsed?.info
          : null;
        owner = parsed?.owner ?? null;
      } catch {
        owner = null;
      }
      if (owner) accountsWithOwner.push({ amountBase: balanceBase, owner });
    }

    const protocolVaultOwners = new Set<string>();
    for (const a of accountsWithOwner) {
      if (a.owner !== curvePda && a.amountBase > totalBaseSupply * 0.5) {
        protocolVaultOwners.add(a.owner);
      }
    }
    const external = accountsWithOwner
      .filter((a) => a.owner !== curvePda && !protocolVaultOwners.has(a.owner))
      .sort((a, b) => b.amountBase - a.amountBase);

    if (external.length > 0) {
      top10ConcentrationPct =
        external.slice(0, 10).reduce((sum, a) => {
          const pct =
            totalBaseSupply > 0 ? (a.amountBase / totalBaseSupply) * 100 : 0;
          return sum + pct;
        }, 0) || null;
    }

    const creatorEntry = external.find((a) => a.owner === CREATOR_WALLET);
    if (creatorEntry) {
      creator = {
        wallet: CREATOR_WALLET,
        holdingPct:
          totalBaseSupply > 0
            ? (creatorEntry.amountBase / totalBaseSupply) * 100
            : null,
        balanceMulo: fromBaseUnits(creatorEntry.amountBase, MULOCOIN.decimals),
      };
    }
  } catch (err) {
    console.error(
      "Concentration fetch failed:",
      err instanceof Error ? err.message : String(err)
    );
  }

  const rugcheck = await fetchRugCheckSummary();

  const pack: TrustPack = {
    status: "ready",
    mintAuthority,
    freezeAuthority,
    creator,
    top10ConcentrationPct,
    rugcheck,
    lastVerifiedAt: Date.now(),
  };

  return NextResponse.json({ success: true, data: pack });
}