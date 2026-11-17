// Intelligent staking recommendation engine.
// Compares native validator staking vs liquid (mSOL) staking based on the
// user's amount, preferences and verified cost data. Never signs or executes.
// Returns a recommendation with reasons; the user always makes the final choice.

export type StakingPreference =
  | "choose_validator"
  | "small_amount"
  | "liquidity"
  | "simple"
  | "direct_control"
  | "compare_returns"
  | "low_protocol_risk";

export interface LiquidProviderOption {
  id: "marinade" | "jito";
  name: string;
  tokenSymbol: string;
  rewardFeePct: number; // % of rewards taken
  grossApyPct: number; // estimated gross APY (base staking + extras)
  delayedWithdrawalFeePct: number;
  instantUnstakeFeePct: number;
  liquidity: "good" | "deepest";
}

const DEFAULT_LIQUID_PROVIDERS: LiquidProviderOption[] = [
  {
    id: "marinade",
    name: "Marinade",
    tokenSymbol: "mSOL",
    rewardFeePct: 0,
    grossApyPct: 7.0,
    delayedWithdrawalFeePct: 0.2,
    instantUnstakeFeePct: 0.3,
    liquidity: "good",
  },
  {
    id: "jito",
    name: "Jito",
    tokenSymbol: "JitoSOL",
    rewardFeePct: 4,
    grossApyPct: 7.6,
    delayedWithdrawalFeePct: 0.1,
    instantUnstakeFeePct: 0.3,
    liquidity: "deepest",
  },
];

export interface ProviderComparison {
  id: "marinade" | "jito";
  name: string;
  tokenSymbol: string;
  rewardFeePct: number;
  grossApyPct: number;
  netApyPct: number; // after reward fee + exit-cost amortisation
  delayedWithdrawalFeePct: number;
  instantUnstakeFeePct: number;
  liquidity: "good" | "deepest";
}

export function compareLiquidProviders(
  providers: LiquidProviderOption[] = DEFAULT_LIQUID_PROVIDERS,
): ProviderComparison[] {
  return providers
    .map((p) => {
      // Net APY: rewards after protocol fee, minus a small exit-cost amortisation
      const afterFee = p.grossApyPct * (1 - p.rewardFeePct / 100);
      const exitDrag = p.delayedWithdrawalFeePct * 0.1;
      return {
        id: p.id,
        name: p.name,
        tokenSymbol: p.tokenSymbol,
        rewardFeePct: p.rewardFeePct,
        grossApyPct: p.grossApyPct,
        netApyPct: Number((afterFee - exitDrag).toFixed(2)),
        delayedWithdrawalFeePct: p.delayedWithdrawalFeePct,
        instantUnstakeFeePct: p.instantUnstakeFeePct,
        liquidity: p.liquidity,
      };
    })
    .sort((a, b) => b.netApyPct - a.netApyPct);
}

export type StakingPathway = "native" | "liquid";

export interface RecommendationInput {
  amountSol: number;
  solPriceUsd: number;
  preferences: StakingPreference[];
  nativeMinSol: number; // e.g. 1
  nativeEstimatedApyPct: number; // e.g. 7
  liquidEstimatedApyPct: number; // e.g. 7 (mSOL, 0% reward fee)
  liquidWithdrawalFeePct: number; // 0.2
  liquidInstantUnstakeFeePct: number; // ~0.3
  hasExistingLiquidAta: boolean;
}

export interface RecommendationResult {
  recommended: StakingPathway;
  confidence: "high" | "medium" | "low";
  headline: string;
  reasons: string[];
  native: {
    viable: boolean;
    minSol: number;
    estimatedApyPct: number;
    protocolRisk: "none" | "low";
    liquidity: "epoch-bound";
    pros: string[];
    cons: string[];
  };
  liquid: {
    viable: boolean;
    minSol: number;
    estimatedApyPct: number;
    protocolRisk: "additional";
    liquidity: "market-dependent";
    pros: string[];
    cons: string[];
  };
  liquidProviders: ProviderComparison[];
  disclaimer: string;
}

const MIN_VIABLE_USD = 5;

export function recommendStaking(input: RecommendationInput): RecommendationResult {
  const {
    amountSol,
    solPriceUsd,
    preferences,
    nativeMinSol,
    nativeEstimatedApyPct,
    liquidEstimatedApyPct,
    liquidWithdrawalFeePct,
    hasExistingLiquidAta,
  } = input;

  const nativeViable = amountSol >= nativeMinSol;
  const amountUsd = amountSol * (solPriceUsd > 0 ? solPriceUsd : 0);

  const wantsValidator = preferences.includes("choose_validator") || preferences.includes("direct_control");
  const wantsSmall = preferences.includes("small_amount") || amountSol < nativeMinSol;
  const wantsLiquidity = preferences.includes("liquidity");
  const wantsSimple = preferences.includes("simple");
  const wantsLowRisk = preferences.includes("low_protocol_risk");
  const wantsCompare = preferences.includes("compare_returns");

  const nativePros = [
    "You choose the individual validator.",
    "No additional liquid-staking protocol risk.",
    "Direct native rewards via Solana's staking mechanism.",
    "Full control of staker/withdrawer authorities.",
  ];
  const nativeCons = [
    "Minimum ~1 SOL (protocol rule, SIMD-0490).",
    "Activation takes up to one epoch; rewards start next epoch.",
    "Withdrawal requires deactivation (1–2 epoch cooldown).",
    "No liquid token — capital is locked while staked.",
  ];
  const liquidPros = [
    "Start with smaller amounts (subject to fees).",
    "Receive a liquid token you can use in DeFi.",
    "Exchange rate accrues rewards automatically — no claiming.",
    "Instant exit via swap (subject to liquidity/slippage).",
  ];
  const liquidCons = [
    "Additional protocol, smart-contract and liquidity risk.",
    "The liquid token's market price can trade below its SOL value.",
    "Delayed unstake carries a fee and a 1–2 epoch wait.",
    "Validator selection is protocol-managed, not yours.",
  ];

  // Decision logic
  let recommended: StakingPathway = "native";
  const reasons: string[] = [];

  if (!nativeViable) {
    recommended = "liquid";
    reasons.push(
      `Your amount (${amountSol.toFixed(4)} SOL ≈ $${amountUsd.toFixed(2)}) is below the native minimum of ${nativeMinSol} SOL, so native staking is not viable. Liquid staking is the available pathway.`
    );
  } else if (wantsValidator) {
    recommended = "native";
    reasons.push("You want to choose your own validator — only native staking supports direct validator selection.");
  } else if (wantsLowRisk) {
    recommended = "native";
    reasons.push("You prefer fewer additional protocol risks — native staking uses only the Solana staking program.");
  } else if (wantsLiquidity) {
    recommended = "liquid";
    reasons.push("You want liquidity/access to a liquid token — liquid staking provides that, subject to market conditions.");
  } else if (wantsSmall) {
    recommended = "liquid";
    reasons.push("You want to start small — liquid staking supports smaller deposits (subject to fees).");
  } else if (wantsSimple) {
    recommended = "liquid";
    reasons.push("You want simplicity — liquid staking handles validator selection and compounding automatically.");
  } else if (wantsCompare) {
    // Compare net estimated returns after known fees
    const nativeNet = nativeEstimatedApyPct;
    const liquidNet = liquidEstimatedApyPct - liquidWithdrawalFeePct * 0.1; // rough exit-cost adjustment
    if (liquidNet > nativeNet + 0.2) {
      recommended = "liquid";
      reasons.push(`Estimated net return favours liquid staking (${liquidEstimatedApyPct.toFixed(2)}% vs ${nativeEstimatedApyPct.toFixed(2)}% before exit costs).`);
    } else if (nativeNet > liquidNet + 0.2) {
      recommended = "native";
      reasons.push(`Estimated net return favours native staking (${nativeEstimatedApyPct.toFixed(2)}% vs ${liquidEstimatedApyPct.toFixed(2)}%).`);
    } else {
      recommended = "native";
      reasons.push("Estimated returns are comparable; native staking is recommended for lower protocol risk.");
    }
  } else {
    // Default: native for >= 1 SOL (flagship, lower risk)
    recommended = "native";
    reasons.push("For amounts of 1 SOL or more with no strong preference, native staking is recommended for direct control and lower protocol risk.");
  }

  // Confidence
  let confidence: "high" | "medium" | "low" = "medium";
  if (!nativeViable && amountSol > 0) confidence = "high";
  if (amountUsd < MIN_VIABLE_USD && recommended === "liquid") confidence = "low";
  if (hasExistingLiquidAta && recommended === "liquid") confidence = "high";

  const headline =
    recommended === "native"
      ? "Native validator staking is likely more suitable for you."
      : "Liquid staking is likely more suitable for you.";

  return {
    recommended,
    confidence,
    headline,
    reasons,
    native: {
      viable: nativeViable,
      minSol: nativeMinSol,
      estimatedApyPct: nativeEstimatedApyPct,
      protocolRisk: "none",
      liquidity: "epoch-bound",
      pros: nativePros,
      cons: nativeCons,
    },
    liquid: {
      viable: true,
      minSol: 0.01,
      estimatedApyPct: liquidEstimatedApyPct,
      protocolRisk: "additional",
      liquidity: "market-dependent",
      pros: liquidPros,
      cons: liquidCons,
    },
    liquidProviders: compareLiquidProviders(),
    disclaimer:
      "This is an informational comparison, not personalised financial advice. " +
      "Staking returns are variable and not guaranteed. Liquid staking tokens carry additional protocol, smart-contract, liquidity and market risks. " +
      "You authorise every transaction through your own wallet.",
  };
}
