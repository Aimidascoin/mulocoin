import type {
  AntiRugFactor,
  AntiRugScore,
  BondingCurveState,
  BuybackVault,
  CreatorVault,
  Holder,
  MarketData,
  PortfolioSnapshot,
  Trade,
  WhaleAlert,
} from "@/types";
import { MULOCOIN } from "@/lib/mulocoin";
import { bondingCurveProgress, marketCapUsd } from "@/lib/derived";

export const MULO_DEMO_MINT = MULOCOIN.mint;
export const MULO_DEMO_WALLETS = {
  alice: "7xK8pL9mQ2Nw3TzRiKjD5GvUyBcXeF4SdoA",
  bob: "8QaN2mZrXcVb7TyWkLp4iHjnD9sGqF5eRtaB",
  carol: "5ZnMpT6hUjLk9wQxRfY8sDgVcNb4KaZ7PmEo",
};

export function demoMarketData(): MarketData {
  return {
    status: "ready",
    priceUsd: 0.000214,
    priceSol: 0.00112,
    source: "demo",
    updatedAt: Date.now(),
    marketCapUsd: marketCapUsd(0.000214),
    circulatingSupply: 1_000_000_000,
    change24hPct: 3.42,
    volume24hUsd: 18_400,
    liquidityUsd: 12_250,
  };
}

export function demoBondingCurve(): BondingCurveState {
  return {
    status: "ready",
    currentSol: 38.5,
    targetSol: MULOCOIN.graduationTargetSol,
    progressPct: bondingCurveProgress(38.5),
    source: "demo",
  };
}

export function demoCreatorVault(authorized = false): CreatorVault {
  return {
    status: "ready",
    balanceSol: 4.183,
    feeShare: MULOCOIN.creatorFeeShare,
    authorized,
  };
}

export function demoBuybackVault(): BuybackVault {
  return {
    status: "ready",
    balanceSol: 0.073,
    thresholdSol: MULOCOIN.buybackThresholdSol,
    vaultStatus: "accumulating",
  };
}

export function demoTrades(): Trade[] {
  const now = Date.now();
  return [
    {
      signature: "4xK8mP9nQ2rT1wYzLcBvNmJkHhGfDsAaQwErTyUiOp",
      side: "buy",
      amountSol: 2.4,
      amountMulo: 18420,
      wallet: MULO_DEMO_WALLETS.alice,
      time: now - 12_000,
      confirmed: true,
    },
    {
      signature: "7wQrT3yUiOpAsDfGhJkLzXcVbNmQwErTyUiOp4xK8",
      side: "sell",
      amountSol: 0.5,
      amountMulo: 3120,
      wallet: MULO_DEMO_WALLETS.bob,
      time: now - 34_000,
      confirmed: true,
    },
    {
      signature: "9uIoP2yTrewQ1zXcVbNmAsDfGhJkLzXcVbNmQwErTy",
      side: "buy",
      amountSol: 1.05,
      amountMulo: 8410,
      wallet: MULO_DEMO_WALLETS.carol,
      time: now - 78_000,
      confirmed: true,
    },
    {
      signature: "2mN3bVcXzLkGhFdSaqWeRtYUiOpAsDfGhJkLzXcVbNm",
      side: "buy",
      amountSol: 0.75,
      amountMulo: 5900,
      wallet: MULO_DEMO_WALLETS.alice,
      time: now - 150_000,
      confirmed: true,
    },
  ];
}

export function demoWhaleAlerts(): WhaleAlert[] {
  const now = Date.now();
  return [
    {
      id: "demo-whale-1",
      wallet: MULO_DEMO_WALLETS.alice,
      amountMulo: 250_000,
      valueSol: 310,
      side: "buy",
      time: now - 120_000,
    },
  ];
}

export function demoHolders(): {
  status: "ready";
  holders: Holder[];
  holderCount: number;
  externalHolders: number;
  totalNonZero: number;
} {
  const supplyPct = (balance: number) => (balance / MULOCOIN.totalSupply) * 100;
  const holders: Holder[] = [
    { rank: 1, owner: MULO_DEMO_WALLETS.alice, balanceMulo: 180_000_000, supplyPct: supplyPct(180_000_000) },
    { rank: 2, owner: MULO_DEMO_WALLETS.bob, balanceMulo: 96_500_000, supplyPct: supplyPct(96_500_000) },
    { rank: 3, owner: MULO_DEMO_WALLETS.carol, balanceMulo: 42_300_000, supplyPct: supplyPct(42_300_000) },
  ];
  return {
    status: "ready",
    holders,
    holderCount: 1_842,
    externalHolders: 1_839,
    totalNonZero: 1_842,
  };
}

export function demoAntiRug(): AntiRugScore {
  const factors: AntiRugFactor[] = [
    {
      key: "mintAuthority",
      label: "Mint Authority",
      status: "pass",
      note: "Mint authority renounced",
    },
    {
      key: "freezeAuthority",
      label: "Freeze Authority",
      status: "pass",
      note: "No freeze authority",
    },
    {
      key: "liquidity",
      label: "Liquidity",
      status: "warning",
      note: "Bonding curve pool active",
    },
    {
      key: "creatorConcentration",
      label: "Creator Concentration",
      status: "warning",
      note: "Creator holds 18% of supply",
    },
    {
      key: "contractVerification",
      label: "Contract Verification",
      status: "unknown",
      note: "Trading program not verified",
    },
    {
      key: "upgradeAuthority",
      label: "Upgrade Authority",
      status: "pass",
      note: "No upgrade authority detected",
    },
  ];
  return {
    status: "ready",
    score: 82,
    riskLabel: "LOW RISK",
    factors,
  };
}

export interface Candlestick {
  time: number;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

function round6(value: number): number {
  return Math.round(value * 1e6) / 1e6;
}

function round0(value: number): number {
  return Math.round(value);
}

export function demoCandles(
  count = 140,
  intervalSec = 60,
  startPrice = 0.000214
): Candlestick[] {
  const candles: Candlestick[] = [];
  let price = startPrice;
  const now = Math.floor(Date.now() / 1000);
  let volumeBase = 1200;

  for (let i = count; i >= 0; i--) {
    const wave = Math.sin(i / 9) * 0.0000042;
    const drift = (Math.random() - 0.48) * 0.000005 + wave;
    const open = price;
    const close = round6(Math.max(0.00004, open + drift));
    const high = round6(Math.max(open, close) + Math.random() * 0.0000045);
    const low = round6(Math.min(open, close) - Math.random() * 0.0000045);
    volumeBase = round0(Math.max(300, volumeBase + (Math.random() - 0.5) * 900));
    candles.push({
      time: now - i * intervalSec,
      open,
      high,
      low,
      close,
      volume: volumeBase,
    });
    price = close;
  }
  return candles;
}

export function demoPortfolio(
  solBalance: number | null,
  muloBalance: number | null
): PortfolioSnapshot {
  return {
    totalValueUsd: 214.0,
    solBalance: solBalance ?? 12.48,
    muloBalance: muloBalance ?? 1_245_000,
    usdSupported: true,
    assets: [
      { symbol: "SOL", balance: solBalance ?? 12.48, valueUsd: 120.5 },
      {
        symbol: "MULO",
        balance: muloBalance ?? 1_245_000,
        valueUsd: 93.5,
      },
    ],
  };
}