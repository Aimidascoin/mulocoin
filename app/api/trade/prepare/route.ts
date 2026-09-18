import { NextResponse } from "next/server";
import { PublicKey } from "@solana/web3.js";
import { getTradingProvider } from "@/lib/trading/provider";
import { validateSlippage } from "@/lib/trading";
import { TRADE_MESSAGES } from "@/lib/trading/messages";
import { MULO_MINT } from "@/lib/constants";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const body = (await request.json().catch(() => null)) as {
    side?: string;
    amount?: number;
    mint?: string;
    slippage?: number;
    wallet?: string;
  } | null;

  if (!body) {
    return NextResponse.json({ success: false, error: TRADE_MESSAGES.INVALID_BODY }, { status: 400 });
  }
  const { side, amount, mint, slippage, wallet } = body;

  if (side !== "buy" && side !== "sell") {
    return NextResponse.json({ success: false, error: TRADE_MESSAGES.INVALID_SIDE }, { status: 400 });
  }
  if (!wallet || !isValidPubkey(wallet)) {
    return NextResponse.json(
      { success: false, error: TRADE_MESSAGES.WALLET_REQUIRED },
      { status: 400 }
    );
  }
  if (!(typeof amount === "number" && amount > 0)) {
    return NextResponse.json(
      { success: false, error: TRADE_MESSAGES.INVALID_AMOUNT },
      { status: 400 }
    );
  }
  if (mint && mint !== MULO_MINT) {
    return NextResponse.json(
      { success: false, error: TRADE_MESSAGES.INVALID_MINT },
      { status: 400 }
    );
  }
  const slippageOk = validateSlippage(typeof slippage === "number" ? slippage : 0.005);
  if (slippageOk) {
    return NextResponse.json({ success: false, error: slippageOk }, { status: 400 });
  }

  const provider = getTradingProvider();

  const quote = await provider.getQuote({
    side,
    amount,
    mint: MULO_MINT,
    slippage: slippage ?? 0.005,
    wallet,
  });
  if (quote.status !== "ready") {
    return NextResponse.json({
      success: true,
      data: {
        status: "unavailable",
        serializedTxBase64: null,
        programIds: [],
        quoteExpiry: null,
        network: null,
        reason: quote.reason ?? "A fresh verified quote is required.",
      },
    });
  }

  const prepared = await provider.prepareTrade({
    side,
    amount,
    mint: MULO_MINT,
    slippage: slippage ?? 0.005,
    wallet,
    quote,
  });

  return NextResponse.json({ success: true, data: prepared });
}

function isValidPubkey(value: string): boolean {
  try {
    new PublicKey(value);
    return true;
  } catch {
    return false;
  }
}