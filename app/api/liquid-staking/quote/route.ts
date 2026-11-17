import { NextResponse } from "next/server";
import { getLiquidStakingAdapter } from "@/services/liquid-staking";
import { LAMPORTS_PER_SOL } from "@solana/web3.js";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const PUBKEY_RE = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ success: false, error: "Invalid JSON body.", data: null }, { status: 400 });
  }
  const { amountSol, network, provider } = (body ?? {}) as { amountSol?: unknown; network?: unknown; provider?: unknown };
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
      },
    });
  } catch (err) {
    return NextResponse.json(
      { success: false, error: err instanceof Error ? err.message : "Quote failed.", data: null },
      { status: 503 }
    );
  }
}
