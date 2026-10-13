"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useWallet } from "@solana/wallet-adapter-react";
import { SlippageSelector } from "@/components/ui/SlippageSelector";
import { GlassCard } from "@/components/ui/GlassCard";
import { useToast } from "@/components/ui/toast";
import { MUVA } from "@/lib/muva";
import { formatNumber, formatUsd, shortenAddress } from "@/lib/formatting";
import { useWalletConnection } from "@/hooks/useWalletConnection";
import { usePrices } from "@/context/prices/PriceProvider";
import { useMuvaMarket } from "@/hooks/useMuvaMarket";
import {
  signSerializedBase64,
  type AnySigner,
} from "@/lib/wallet/solflare-safe";

type Side = "buy" | "sell";
type Phase = "idle" | "quoting" | "signed" | "signing" | "submitting" | "success";

interface Quote {
  side: Side;
  amountInUi: number;
  outputToken: string;
  outputAmountUi: number;
  minimumAmountOutUi: number;
  tradingFeeUi: number;
  protocolFeeUi: number;
  feeRateBps: number | null;
}

const SWAP_ENDPOINT = "/api/muva/swap";

export function MuvaTradePanel({ curveComplete = false }: { curveComplete?: boolean | null }) {
  const { connected, publicKey, signTransaction } = useWallet();
  const { walletState } = useWalletConnection();
  const { prices } = usePrices();
  const { data: muvaMarket } = useMuvaMarket();
  const { notify } = useToast();

  const [side, setSide] = useState<Side>("buy");
  const [amountIn, setAmountIn] = useState("");
  const [slippage, setSlippage] = useState(0.005);
  const [quote, setQuote] = useState<Quote | null>(null);
  const [phase, setPhase] = useState<Phase>("idle");
  const [signedTx, setSignedTx] = useState<{
    txBase64: string;
    expiresAt: number;
  } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<{ signature: string; explorerUrl: string } | null>(null);

  const quoteTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const quoteSeq = useRef(0);

  const prepare = useCallback(
    async (sideArg: Side, amountNum: number, slippageArg: number) => {
      if (!publicKey) return;
      const seq = ++quoteSeq.current;
      const res = await fetch(`${SWAP_ENDPOINT}/prepare`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          wallet: publicKey.toBase58(),
          side: sideArg,
          amountIn: amountNum,
          slippageBps: Math.round(slippageArg * 10_000),
        }),
      });
      const json = (await res.json().catch(() => null)) as {
        success: boolean;
        error?: string;
        data?: {
          txBase64: string;
          expiresAt: number;
          quote: Quote;
        };
      };
      if (seq !== quoteSeq.current) return;
      if (!res.ok || !json?.success || !json.data) {
        setError(json?.error ?? "Swap quote failed. Try again.");
        setQuote(null);
        setPhase("idle");
        return;
      }
      setError(null);
      setQuote(json.data.quote);
      setSignedTx({ txBase64: json.data.txBase64, expiresAt: json.data.expiresAt });
      setPhase("signed");
    },
    [publicKey]
  );

  const scheduleQuote = useCallback(
    (sideArg: Side, amountStr: string, slippageArg: number) => {
      if (quoteTimer.current) clearTimeout(quoteTimer.current);
      const amountNum = Number(amountStr);
      if (!publicKey || !amountNum || amountNum <= 0) {
        setQuote(null);
        setSignedTx(null);
        setPhase("idle");
        return;
      }
      setPhase("quoting");
      quoteTimer.current = setTimeout(() => {
        void prepare(sideArg, amountNum, slippageArg);
      }, 650);
    },
    [publicKey, prepare]
  );

  useEffect(() => {
    const timer = setTimeout(() => {
      scheduleQuote(side, amountIn, slippage);
    }, 0);
    return () => {
      clearTimeout(timer);
      if (quoteTimer.current) clearTimeout(quoteTimer.current);
    };
  }, [scheduleQuote, side, amountIn, slippage]);

  const switchSide = (next: Side) => {
    setSide(next);
    setQuote(null);
    setSignedTx(null);
    setError(null);
    setPhase("idle");
  };

  const availableBalance = side === "buy" ? walletState.solBalance : walletState.muvaBalance;

  const availableBalanceUsd =
    side === "buy"
      ? prices.solUsd !== null && availableBalance !== null
        ? availableBalance * prices.solUsd
        : null
      : muvaMarket.pool.priceUsd !== null && muvaMarket.pool.priceUsd > 0 && availableBalance !== null
        ? availableBalance * muvaMarket.pool.priceUsd
        : null;

  const confirmSwap = async () => {
    if (!connected || !publicKey || !signTransaction || !signedTx || !quote) return;
    if (Date.now() > signedTx.expiresAt) {
      setPhase("quoting");
      scheduleQuote(side, amountIn, slippage);
      return;
    }
    setPhase("signing");
    try {
      const signedBase64 = await signSerializedBase64(
        signTransaction as AnySigner,
        walletState.walletName,
        signedTx.txBase64
      );
      setPhase("submitting");
      const res = await fetch(`${SWAP_ENDPOINT}/submit`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          signedTxBase64: signedBase64,
          wallet: publicKey.toBase58(),
        }),
      });
      const json = (await res.json().catch(() => null)) as {
        success: boolean;
        error?: string;
        data?: { signature: string; explorerUrl: string };
      };
      if (!json?.success || !json.data) {
        throw new Error(json?.error ?? "Swap submission failed.");
      }
      setSuccess({ signature: json.data.signature, explorerUrl: json.data.explorerUrl });
      setPhase("success");
      notify({
        title: side === "buy" ? "MUVA buy confirmed" : "MUVA sell confirmed",
        message: `Signature ${shortenAddress(json.data.signature, 10)}`,
        variant: "success",
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setError(msg);
      setPhase("signed");
      notify({ title: "Swap failed", message: msg, variant: "error" });
    }
  };

  if (curveComplete === null) {
    return (
      <GlassCard className="text-center py-10 bg-white/[0.03] border-white/10">
        <p className="muted-text text-2xl font-bold">Reading curve state…</p>
        <p className="muted-text text-sm mt-2">
          Checking whether the bonding curve is still live.
        </p>
      </GlassCard>
    );
  }

  if (curveComplete) {
    const reserveSol = muvaMarket.pool.quoteReserve;
    const reserveMulo = muvaMarket.pool.baseReserve;
    return (
      <GlassCard className="text-center py-10 bg-white/[0.03] border-gold/30">
        <p className="gold-text text-2xl font-bold">Curve Migrated</p>
        <p className="muted-text text-sm mt-2 max-w-sm mx-auto leading-relaxed">
          MUVA&apos;s bonding curve filled and the pool migrated to Meteora DAMM
          on launch. Curve swaps on this contract are permanently closed — the
          remaining reserves are migration leftovers:
        </p>
        <p className="mt-4 text-sm tabular-nums">
          <span className="gold-text font-bold">
            {formatNumber(reserveSol, reserveSol < 1 ? 6 : 2)} SOL
          </span>
          <span className="muted-text mx-2">and</span>
          <span className="gold-text font-bold">
            {formatNumber(reserveMulo, 0)} MUVA
          </span>
        </p>
        <p className="muted-text text-xs mt-3 max-w-xs mx-auto leading-relaxed">
          Trading can only resume if MUVA liquidity is re-established on a live
          pool. These funds remain on-chain exactly where they are.
        </p>
      </GlassCard>
    );
  }

  if (!connected) {
    return (
      <GlassCard className="text-center py-10 bg-white/[0.03] border-white/10">
        <p className="muted-text text-2xl font-bold">Connect Wallet</p>
        <p className="muted-text text-sm mt-2">
          Connect a wallet to buy and sell MUVA on the Meteora DBC pool.
        </p>
      </GlassCard>
    );
  }

  const busy = phase === "signing" || phase === "submitting";

  return (
    <GlassCard>
      <div className="flex items-center justify-between mb-4">
        <h2 className="text-sm font-bold uppercase tracking-widest gold-text">
          Swap {MUVA.symbol}
        </h2>
        {publicKey && (
          <span className="text-xs muted-text font-mono">
            {shortenAddress(publicKey.toBase58())}
          </span>
        )}
      </div>

      <div className="grid grid-cols-2 gap-2 mb-4">
        <button
          type="button"
          onClick={() => switchSide("buy")}
          className={`px-4 py-2 rounded-xl text-sm font-bold border transition-colors ${
            side === "buy"
              ? "border-emerald-400/60 bg-[rgba(52,211,153,0.14)] text-emerald-300"
              : "border-white/10 bg-white/5 text-muted hover:text-foreground"
          }`}
        >
          Buy MUVA
        </button>
        <button
          type="button"
          onClick={() => switchSide("sell")}
          className={`px-4 py-2 rounded-xl text-sm font-bold border transition-colors ${
            side === "sell"
              ? "border-red-500/50 bg-[rgba(239,68,68,0.16)] text-red-400"
              : "border-white/10 bg-white/5 text-muted hover:text-foreground"
          }`}
        >
          Sell MUVA
        </button>
      </div>

      <div>
        <div className="flex items-baseline justify-between mb-1">
          <label
            htmlFor="amount"
            className="muted-text text-xs font-semibold uppercase tracking-widest"
          >
            You pay {side === "buy" ? "SOL" : MUVA.symbol}
          </label>
          {availableBalance !== null && (
            <button
              type="button"
              onClick={() =>
                setAmountIn(String(Math.max(0.0000001, availableBalance)))
              }
              className="text-xs gold-text hover:text-gold-strong"
            >
              MAX{" "}
              {formatNumber(availableBalance, availableBalance < 1 ? 6 : 2)}
              {availableBalanceUsd !== null && (
                <span className="muted-text">
                  {" "}
                  · ≈ {formatUsd(availableBalanceUsd)}
                </span>
              )}
            </button>
          )}
        </div>
        <input
          id="amount"
          type="number"
          min={0}
          inputMode="decimal"
          placeholder="0.00"
          value={amountIn}
          onChange={(e) => setAmountIn(e.target.value)}
          className="input-dark w-full !py-3 text-lg tabular-nums"
        />
      </div>

      <div className="mt-4">
        <SlippageSelector value={slippage} onChange={setSlippage} />
      </div>

      <div className="mt-4 space-y-2 text-sm">
        {quote && (
          <>
            <div className="flex justify-between">
              <span className="muted-text">
                You receive {side === "sell" ? "SOL" : MUVA.symbol}
              </span>
              <span className="tabular-nums font-semibold">
                {quote.outputAmountUi === 0
                  ? "0"
                  : formatNumber(
                      quote.outputAmountUi,
                      quote.outputAmountUi < 0.0001 ? 8 : 4
                    )}
              </span>
            </div>
            <div className="flex justify-between text-xs">
              <span className="muted-text">Minimum received</span>
              <span className="tabular-nums">
                {formatNumber(
                  quote.minimumAmountOutUi,
                  quote.minimumAmountOutUi < 0.0001 ? 8 : 4
                )}
              </span>
            </div>
            {quote.feeRateBps !== null && (
              <div className="flex justify-between text-xs">
                <span className="muted-text">DBC fee</span>
                <span className="tabular-nums">
                  {formatNumber(quote.feeRateBps / 100, 2)}%
                </span>
              </div>
            )}
          </>
        )}
        {phase === "quoting" && (
          <p className="text-xs muted-text">Fetching live quote…</p>
        )}
      </div>

      <button
        type="button"
        disabled={
          busy ||
          quote === null ||
          !amountIn ||
          Number(amountIn) <= 0 ||
          phase !== "signed"
        }
        onClick={() => void confirmSwap()}
        className="primary-button w-full mt-5 disabled:opacity-40 disabled:cursor-not-allowed"
      >
        {busy
          ? "Waiting for confirmation…"
          : phase === "success"
            ? "Trade complete"
            : `Confirm ${side === "buy" ? "buy" : "sell"}`}
      </button>

      {phase === "success" && success && (
        <div className="mt-3 text-center">
          <a
            href={success.explorerUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="text-xs gold-text underline"
          >
            View on Solana Explorer
          </a>
        </div>
      )}
      {error && (
        <p className="mt-3 text-xs text-amber-400 bg-amber-500/10 border border-amber-500/30 rounded-lg px-3 py-2">
          {error}
        </p>
      )}
    </GlassCard>
  );
}