import { NextResponse } from "next/server";
import { PublicKey } from "@solana/web3.js";
import { BN } from "bn.js";
import {
  DynamicBondingCurveClient,
  getCurrentPoint,
  swapQuote,
} from "@meteora-ag/dynamic-bonding-curve-sdk";
import { getServerConnection } from "@/services/solana/server";
import { MUVA } from "@/lib/muva";
import { fromBaseUnits } from "@/lib/formatting";
import { TRADE_MESSAGES } from "@/lib/trading/messages";

export const runtime = "nodejs";

const BLOCKHASH_TTL_MS = 90_000;

interface RenderedQuote {
  side: "buy" | "sell";
  amountInRaw: string;
  amountInUi: number;
  inputToken: string;
  outputAmountRaw: string;
  outputAmountUi: number;
  outputToken: string;
  minimumAmountOutRaw: string;
  minimumAmountOutUi: number;
  tradingFeeUi: number;
  protocolFeeUi: number;
  feeRateBps: number | null;
}

export async function POST(request: Request) {
  const body = (await request.json().catch(() => null)) as {
    wallet?: string;
    side?: "buy" | "sell";
    amountIn?: number;
    slippageBps?: number;
  } | null;

  if (!body) {
    return NextResponse.json(
      { success: false, error: TRADE_MESSAGES.INVALID_BODY },
      { status: 400 }
    );
  }

  let wallet: PublicKey;
  try {
    wallet = new PublicKey(body.wallet ?? "");
  } catch {
    return NextResponse.json(
      { success: false, error: TRADE_MESSAGES.WALLET_REQUIRED },
      { status: 400 }
    );
  }

  const side = body.side === "sell" ? "sell" : "buy";
  const amountIn = Number(body.amountIn);
  if (!Number.isFinite(amountIn) || amountIn <= 0) {
    return NextResponse.json(
      { success: false, error: "A positive swap amount is required." },
      { status: 400 }
    );
  }

  const slippageBps = Math.min(
    5_000,
    Math.max(0, Math.round(Number(body.slippageBps ?? 50)))
  );

  const connection = getServerConnection();
  const client = DynamicBondingCurveClient.create(connection, "confirmed");
  const pool = new PublicKey(MUVA.pool);

  try {
    const [poolState, poolConfig] = await Promise.all([
      client.state.getPool(pool),
      client.state.getPoolConfig(MUVA.config),
    ]);

    if (!poolState || !poolConfig) {
      return NextResponse.json(
        { success: false, error: "The MUVA pool is not available." },
        { status: 400 }
      );
    }

    const swapBaseForQuote = side === "sell";
    const inputDecimals = swapBaseForQuote ? MUVA.decimals : MUVA.quoteDecimals;
    const outputDecimals = swapBaseForQuote
      ? MUVA.quoteDecimals
      : MUVA.decimals;

    const amountInRaw = new BN(
      Math.round(amountIn * 10 ** inputDecimals)
    );
    if (amountInRaw.lte(new BN(0))) {
      return NextResponse.json(
        { success: false, error: "The swap amount is too small." },
        { status: 400 }
      );
    }

    const currentPoint = await getCurrentPoint(
      connection,
      poolConfig.activationType
    );

    const quote = swapQuote(
      poolState,
      poolConfig,
      swapBaseForQuote,
      amountInRaw,
      slippageBps,
      false,
      currentPoint,
      false
    );

    if (!quote || quote.outputAmount.lte(new BN(0))) {
      return NextResponse.json(
        { success: false, error: "The swap would receive zero tokens." },
        { status: 400 }
      );
    }

    const minimumAmountOut = quote.minimumAmountOut;

    const tx = await client.pool.swap({
      owner: wallet,
      pool,
      amountIn: amountInRaw,
      minimumAmountOut,
      swapBaseForQuote,
      referralTokenAccount: null,
    });

    tx.feePayer = wallet;
    const { blockhash, lastValidBlockHeight } =
      await connection.getLatestBlockhash("confirmed");
    tx.recentBlockhash = blockhash;

    const rendered: RenderedQuote = {
      side,
      amountInRaw: amountInRaw.toString(),
      amountInUi: amountIn,
      inputToken: swapBaseForQuote ? MUVA.symbol : "SOL",
      outputAmountRaw: quote.outputAmount.toString(),
      outputAmountUi: fromBaseUnits(quote.outputAmount.toNumber(), outputDecimals),
      outputToken: swapBaseForQuote ? "SOL" : MUVA.symbol,
      minimumAmountOutRaw: minimumAmountOut.toString(),
      minimumAmountOutUi: fromBaseUnits(minimumAmountOut.toNumber(), outputDecimals),
      tradingFeeUi: quote.tradingFee
        ? fromBaseUnits(quote.tradingFee.toNumber(), outputDecimals)
        : 0,
      protocolFeeUi: quote.protocolFee
        ? fromBaseUnits(quote.protocolFee.toNumber(), outputDecimals)
        : 0,
      feeRateBps: null,
    };

    if (quote.outputAmount.gt(new BN(0))) {
      const fees = (quote.tradingFee ?? new BN(0)).add(
        quote.protocolFee ?? new BN(0)
      );
      rendered.feeRateBps = fees
        .mul(new BN(10_000))
        .div(quote.outputAmount)
        .toNumber();
    }

    return NextResponse.json({
      success: true,
      data: {
        txBase64: tx.serialize({ requireAllSignatures: false }).toString("base64"),
        blockhash,
        lastValidBlockHeight,
        expiresAt: Date.now() + BLOCKHASH_TTL_MS,
        pool: MUVA.pool,
        quote: rendered,
      },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return NextResponse.json(
      { success: false, error: friendlySwapError(message) },
      { status: 400 }
    );
  }
}

function friendlySwapError(raw: string): string {
  const map: Array<[RegExp, string]> = [
    [
      /insufficient|0x1/i,
      "The wallet does not have enough balance for this swap.",
    ],
    [
      /maximumamountout|slippage|price/i,
      "The price moved past your slippage limit. Try a higher slippage or a smaller amount.",
    ],
    [
      /reserve|migration/i,
      "The pool reserves do not support this swap size right now.",
    ],
  ];
  for (const [pattern, hint] of map) {
    if (pattern.test(raw)) return `${hint} Raw error: ${raw.slice(0, 240)}`;
  }
  return `The Meteora DBC program rejected the swap. ${raw.slice(0, 240)}`;
}