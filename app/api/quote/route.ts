import { NextResponse } from "next/server";
import { PublicKey } from "@solana/web3.js";
import { getTradingProvider } from "@/lib/trading/provider";
import { validateSlippage } from "@/lib/trading";
import { TRADE_MESSAGES } from "@/lib/trading/messages";
import { MULO_MINT } from "@/lib/constants";

export const runtime = "nodejs";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const side = searchParams.get("side");
  const amount = Number(searchParams.get("amount") ?? 0);
  const mint = searchParams.get("mint") ?? MULO_MINT;
  const slippage = Number(searchParams.get("slippage") ?? 0.005);
  const wallet = searchParams.get("wallet") ?? undefined;

  if (side !== "buy" && side !== "sell") {
    return NextResponse.json({ success: false, error: TRADE_MESSAGES.INVALID_SIDE }, { status: 400 });
  }
  if (!(amount > 0)) {
    return NextResponse.json(
      { success: false, error: TRADE_MESSAGES.INVALID_AMOUNT },
      { status: 400 }
    );
  }
  if (mint !== MULO_MINT) {
    return NextResponse.json(
      { success: false, error: TRADE_MESSAGES.INVALID_MINT },
      { status: 400 }
    );
  }
  if (wallet && !isValidPubkey(wallet)) {
    return NextResponse.json(
      { success: false, error: TRADE_MESSAGES.INVALID_WALLET },
      { status: 400 }
    );
  }
  const slippageError = validateSlippage(slippage);
  if (slippageError) {
    return NextResponse.json({ success: false, error: slippageError }, { status: 400 });
  }

  const provider = getTradingProvider();
  const quote = await provider.getQuote({ side, amount, mint, slippage, wallet });
  return NextResponse.json({ success: true, data: quote });
}

function isValidPubkey(value: string): boolean {
  try {
    new PublicKey(value);
    return true;
  } catch {
    return false;
  }
}