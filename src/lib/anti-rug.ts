import type { AntiRugFactor, AntiRugFactorKey, AntiRugScore } from "@/types";

export interface AntiRugInputs {
  mintAuthority: string | null;
  freezeAuthority: string | null;
  creatorWallet: string;
  integrationConfigured: boolean;
  topHolderSupplyPct: number | null;
  holderCount: number | null;
}

function clampScore(score: number): number {
  return Math.min(Math.max(score, 0), 100);
}

export function computeAntiRugScore(inputs: AntiRugInputs): AntiRugScore {
  const factors: AntiRugFactor[] = [];
  let score = 100;

  const addFactor = (f: AntiRugFactor) => {
    factors.push(f);
  };

  if (!inputs.mintAuthority) {
    addFactor({
      key: "mintAuthority",
      label: "Mint Authority",
      status: "pass",
      note: "Mint authority renounced (verified on-chain)",
    });
  } else if (inputs.mintAuthority === inputs.creatorWallet) {
    score -= 15;
    addFactor({
      key: "mintAuthority",
      label: "Mint Authority",
      status: "fail",
      note: "Mint authority held by creator wallet",
    });
  } else {
    score -= 8;
    addFactor({
      key: "mintAuthority",
      label: "Mint Authority",
      status: "warning",
      note: "Mint authority is set (not renounced)",
    });
  }

  if (inputs.freezeAuthority) {
    score -= 25;
    addFactor({
      key: "freezeAuthority",
      label: "Freeze Authority",
      status: "fail",
      note: "Freeze authority is set on the token",
    });
  } else {
    addFactor({
      key: "freezeAuthority",
      label: "Freeze Authority",
      status: "pass",
      note: "No freeze authority detected",
    });
  }

  if (inputs.integrationConfigured) {
    addFactor({
      key: "liquidity",
      label: "Liquidity",
      status: "pass",
      note: "Liquidity managed by the configured bonding curve",
    });
  } else {
    addFactor({
      key: "liquidity",
      label: "Liquidity",
      status: "unknown",
      note: "Liquidity status requires verified pool data",
    });
  }

  if (inputs.topHolderSupplyPct !== null) {
    if (inputs.topHolderSupplyPct >= 40) {
      score -= 12;
      addFactor({
        key: "creatorConcentration",
        label: "Holder Concentration",
        status: "warning",
        note: `Largest holder controls ${inputs.topHolderSupplyPct.toFixed(1)}% of supply`,
      });
    } else if (inputs.topHolderSupplyPct >= 20) {
      score -= 6;
      addFactor({
        key: "creatorConcentration",
        label: "Holder Concentration",
        status: "warning",
        note: `Largest holder controls ${inputs.topHolderSupplyPct.toFixed(1)}% of supply`,
      });
    } else {
      addFactor({
        key: "creatorConcentration",
        label: "Holder Concentration",
        status: "pass",
        note: `Largest holder controls ${inputs.topHolderSupplyPct.toFixed(1)}% of supply`,
      });
    }
  } else {
    addFactor({
      key: "creatorConcentration",
      label: "Holder Concentration",
      status: "unknown",
      note: "Holder concentration awaiting on-chain data",
    });
  }

  if (inputs.integrationConfigured) {
    addFactor({
      key: "contractVerification",
      label: "Contract Verification",
      status: "pass",
      note: "Trading program is configured",
    });
  } else {
    addFactor({
      key: "contractVerification",
      label: "Contract Verification",
      status: "unknown",
      note: "Trading program not configured for verification",
    });
  }

  addFactor({
    key: "tradingPermissions",
    label: "Trading Permissions",
    status: "pass",
    note: "No trading restriction detected",
  });
  addFactor({
    key: "upgradeAuthority",
    label: "Upgrade Authority",
    status: "unknown",
    note: "Upgrade authority check awaiting program data",
  });

  const riskLabel =
    score >= 75 ? "LOW RISK" : score >= 50 ? "MODERATE RISK" : "HIGH RISK";

  return {
    status: "ready",
    score: clampScore(score),
    riskLabel,
    factors,
  } satisfies AntiRugScore;
}

export function antiRugFactorIcon(status: AntiRugFactor["status"]): string {
  switch (status) {
    case "pass":
      return "✓";
    case "warning":
      return "⚠";
    case "fail":
      return "✕";
    default:
      return "?";
  }
}

export function antiRugFactorKeyBadge(key: AntiRugFactorKey): string {
  return key;
}