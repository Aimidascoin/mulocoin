import { NextResponse } from "next/server";
import { getLiquidStakingAdapter } from "@/services/liquid-staking";
import { LAMPORTS_PER_SOL } from "@solana/web3.js";
import { computePlatformFee, feeLamportsToSol } from "@/lib/liquid-staking/platform-fee";
import { getLiquidStakingRevenueConfig } from "@/lib/liquid-staking/revenue-config";
import { normalizeReferrer } from "@/lib/liquid-staking/referral";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ success: false, error: "Invalid JSON body.", data: null }, { status: 400 });
  }
  const { amountSol, network, provider, referrer, wallet } = (body ?? {}) as {
    amountSol?: unknown;
    network?: unknown;
    provider?: unknown;
    referrer?: unknown;
    wallet?: unknown;
  };
  const net = network === "devnet" ? "devnet" : "mainnet-beta";
  const providerId = provider === "jito" ? "jito" : "marinade";
  const amount = Number(amountSol);
  if (!Number.isFinite(amount) || amount <= 0) {
    return NextResponse.json({ success: false, error: "amountSol must be a positive number.", data: null }, { status: 400 });
  }

  try {
    const adapter = getLiquidStakingAdapter(providerId);
    const info = await adapter.getInfo(net);
    const rate = await adapter.getExchangeRate(net);
    const minDeposit = await adapter.getMinimumDepositSol(net);

    const inputLamports = Math.round(amount * LAMPORTS_PER_SOL);
    const estimatedTokenOutput = amount * rate.mSolPerSol;

    // Server-side disclosure of the SAME fee the prepare route will build.
    // The wallet is used only to reject self-referrals here; prepare revalidates.
    const revenue = getLiquidStakingRevenueConfig();
    const validatedReferrer = normalizeReferrer(
      referrer,
      typeof wallet === "string" ? wallet : ""
    );
    const feeSplit = computePlatformFee(inputLamports, revenue, validatedReferrer);
    // Fixed costs: ATA rent (~0.00204 SOL) + tx fee (~0.000005 SOL)
    const ataRentSol = 0.00204;
    const txFeeSol = 0.00001;
    const totalCostSol = ataRentSol + txFeeSol;
    const netInvestedSol = Math.max(0, amount - totalCostSol);

    return NextResponse.json({
      success: true,
      error: null,
      data: {
        provider: providerId,
        tokenSymbol: info.tokenSymbol,
        inputSol: amount,
        inputLamports,
        exchangeRate: rate.mSolPerSol,
        mSolPerSol: rate.mSolPerSol,
        solPerMSol: rate.solPerMSol,
        estimatedTokenOutput,
        ataRentSol,
        txFeeSol,
        totalCostSol,
        netInvestedSol,
        minViableSol: minDeposit,
        lastUpdated: rate.lastUpdated,
        platformFeeSol: feeLamportsToSol(feeSplit.totalLamports),
        buybackSol: feeLamportsToSol(feeSplit.buybackLamports),
        referrerSol: feeLamportsToSol(feeSplit.referrerLamports),
        referrerAddress: feeSplit.referrerAddress,
        feeBps: feeSplit.enabled ? revenue.feeBps : 0,
        referralFeeBps: feeSplit.enabled ? revenue.feeBps * revenue.referralShare : 0,
      },
    });
  } catch (err) {
    return NextResponse.json(
      { success: false, error: err instanceof Error ? err.message : "Quote failed.", data: null },
      { status: 503 }
    );
  }
}
