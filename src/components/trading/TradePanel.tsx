"use client";

import { useEffect, useMemo, useState } from "react";
import { useWallet, useConnection } from "@solana/wallet-adapter-react";
import { VersionedTransaction } from "@solana/web3.js";
import { useMarketData } from "@/hooks/useMarketData";
import { useTradingIntegration } from "@/hooks/useTradingIntegration";
import { useWalletConnection } from "@/hooks/useWalletConnection";
import { GlassCard } from "@/components/ui/GlassCard";
import { Tabs } from "@/components/ui/Tabs";
import { SlippageSelector } from "@/components/ui/SlippageSelector";
import { Button } from "@/components/ui/Button";
import { Modal } from "@/components/ui/Modal";
import { Badge } from "@/components/ui/Badge";
import { useToast } from "@/components/ui/toast";
import {
  formatNumber,
  formatMulo,
  formatSolShort,
  formatRelativeTime,
} from "@/lib/formatting";
import { MULOCOIN } from "@/lib/mulocoin";
import { buildTradePreview } from "@/lib/trading";
import { DEMO_MODE, MULO_MINT } from "@/lib/constants";

type Side = "buy" | "sell";

const BUY_QUICK = [0.1, 0.5, 1, 5];
const SELL_QUICK = [0.25, 0.5, 0.75, 1];
const PLATFORM_FEE_PCT = 0.01;

function errorMessage(err: unknown): string {
  if (err instanceof Error && err.message) return err.message;
  return String(err ?? "Unknown wallet error.");
}

export function TradePanel() {
  const { connected, publicKey, sendTransaction, signTransaction } = useWallet();
  const { connection } = useConnection();
  const { walletState } = useWalletConnection();
  const { data: market } = useMarketData();
  const { config: integration, loading: integrationLoading } =
    useTradingIntegration();
  const { notify } = useToast();

  const [side, setSide] = useState<Side>("buy");
  const [amount, setAmount] = useState("");
  const [slippage, setSlippage] = useState<number>(MULOCOIN.defaultSlippage);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [txLoading, setTxLoading] = useState(false);

  const priceSol = market.priceSol;
  const parsedAmount = Number(amount) || 0;
  const amountValid = parsedAmount > 0;

  const integrationReady = integration.configured;
  const partnerFeePct = integration.partnerFeeRatio;

  const totalFeePct = PLATFORM_FEE_PCT + partnerFeePct;

  const fee = useMemo(() => {
    if (!amountValid || priceSol === null || priceSol <= 0) return null;
    return parsedAmount * totalFeePct;
  }, [parsedAmount, amountValid, priceSol, totalFeePct]);

  const netAmount = useMemo(() => {
    if (fee === null) return null;
    return parsedAmount - fee;
  }, [parsedAmount, fee]);

  const feeAdjustedEstimate = useMemo(() => {
    if (netAmount === null || priceSol === null || priceSol <= 0) return null;
    if (side === "buy") return netAmount / priceSol;
    return netAmount * priceSol;
  }, [side, netAmount, priceSol]);

  const avgPrice = useMemo(() => {
    if (priceSol === null || priceSol <= 0) return null;
    return side === "buy" ? priceSol : 1 / priceSol;
  }, [side, priceSol]);

  const avgPriceUnit = side === "buy" ? "MULO/SOL" : "SOL/MULO";

  const minimumReceived = useMemo(() => {
    if (feeAdjustedEstimate === null) return null;
    return feeAdjustedEstimate * (1 - slippage);
  }, [feeAdjustedEstimate, slippage]);

  const effectivePrice = useMemo(() => {
    if (feeAdjustedEstimate === null || feeAdjustedEstimate <= 0) return null;
    return parsedAmount / feeAdjustedEstimate;
  }, [parsedAmount, feeAdjustedEstimate]);

  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  const quoteAge = useMemo(() => {
    if (!market.updatedAt) return null;
    return Math.floor((now - market.updatedAt) / 1000);
  }, [market.updatedAt, now]);

  const insufficient =
    side === "buy"
      ? walletState.solBalance !== null &&
        parsedAmount > walletState.solBalance
      : walletState.muloBalance !== null &&
        parsedAmount > walletState.muloBalance;

  const quickAmounts = side === "buy" ? BUY_QUICK : SELL_QUICK;

  function applyQuick(multiplier: number) {
    if (side === "buy") {
      setAmount(String(multiplier));
      return;
    }
    const balance = walletState.muloBalance ?? 0;
    setAmount(String(balance * multiplier));
  }

  function openPreview() {
    if (!amountValid) return;
    if (!connected) return;
    if (!integrationReady) return;
    setPreviewOpen(true);
  }

  const preview = amountValid
    ? buildTradePreview({
        side,
        amount: parsedAmount,
        slippage,
        priceSol,
        config: integration,
      })
    : null;

  const TX_TIMEOUT_MS = 180_000;

  function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
    return new Promise<T>((resolve, reject) => {
      const timer = setTimeout(
        () =>
          reject(
            new Error(
              "Your wallet approval is taking too long. If a Solana transaction is failing, retry with a fresh amount or a slightly higher slippage."
            )
          ),
        ms
      );
      promise.then(
        (value) => {
          clearTimeout(timer);
          resolve(value);
        },
        (err) => {
          clearTimeout(timer);
          reject(err);
        }
      );
    });
  }

  async function executeTrade(): Promise<{
    signature: string;
    broadcast: string;
    confirmed: boolean;
  }> {
    if (!publicKey) throw new Error("Wallet is not connected.");
    const wallet = publicKey.toBase58();

    const quoteRes = await fetch(
      `/api/quote?side=${side}&amount=${parsedAmount}&mint=${MULO_MINT}&slippage=${slippage}&wallet=${wallet}`,
      { cache: "no-store" }
    );
    const quoteJson = (await quoteRes.json().catch(() => null)) as {
      success?: boolean;
      error?: string;
      data?: { status?: string; reason?: string } | null;
    } | null;
    if (!quoteJson?.success || quoteJson.data?.status !== "ready") {
      throw new Error(
        quoteJson?.data?.reason ??
          quoteJson?.error ??
          "Could not obtain a fresh quote."
      );
    }

    const prepareRes = await fetch("/api/trade/prepare", {
      method: "POST",
      cache: "no-store",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        side,
        amount: parsedAmount,
        mint: MULO_MINT,
        slippage,
        wallet,
        quote: quoteJson.data,
      }),
    });
    const prepareJson = (await prepareRes.json().catch(() => null)) as {
      success?: boolean;
      data?: { status?: string; serializedTxBase64?: string | null; reason?: string } | null;
    } | null;
    const serialized = prepareJson?.data?.serializedTxBase64;
    if (prepareJson?.data?.status !== "ready" || !serialized) {
      throw new Error(
        prepareJson?.data?.reason ?? "Transaction preparation failed."
      );
    }

    const transaction = VersionedTransaction.deserialize(
      Buffer.from(serialized, "base64")
    );

    let signature = "";
    let broadcast = "";
    let confirmed = false;
    const attemptWalletBroadcast = async (): Promise<void> => {
      signature = await sendTransaction(transaction, connection);
      broadcast = "client";
      try {
        await connection.confirmTransaction(signature, "confirmed");
        confirmed = true;
      } catch {
        confirmed = false;
      }
    };

    if (typeof signTransaction === "function") {
      const walletErrors: string[] = [];
      let signedTxBase64: string | null = null;
      try {
        const signed = await signTransaction(transaction);
        signedTxBase64 = Buffer.from(signed.serialize()).toString("base64");
      } catch (signErr) {
        walletErrors.push(errorMessage(signErr));
      }

      if (signedTxBase64) {
        let confirmedSell = false;
        try {
          const submitRes = await fetch("/api/trade/submit", {
            method: "POST",
            cache: "no-store",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              signedTxBase64,
              wallet,
            }),
          });
          const submitJson = (await submitRes.json().catch(() => null)) as {
            success?: boolean;
            data?: {
              status?: string;
              signature?: string;
              broadcast?: string;
              confirmed?: boolean;
              err?: string | null;
            } | null;
            error?: string;
          } | null;
          if (
            submitJson?.success &&
            submitJson.data?.status === "submitted" &&
            submitJson.data.signature
          ) {
            signature = submitJson.data.signature;
            broadcast = submitJson.data.broadcast ?? "server";
            confirmed = Boolean(submitJson.data.confirmed);
            if (submitJson.data.err) {
              throw new Error(submitJson.data.err);
            }
            return { signature, broadcast, confirmed };
          }
          throw new Error(
            submitJson?.error ?? "Server broadcast failed; retrying raw broadcast."
          );
        } catch (submitErr) {
          // The transaction is already signed — do NOT ask the wallet to sign
          // again (that produces a second approval prompt and a failure loop).
          // Resend the exact signed bytes once via our RPC as a fallback.
          try {
            const signedResend = VersionedTransaction.deserialize(
              Buffer.from(signedTxBase64, "base64")
            );
            const resent = await connection.sendRawTransaction(
              signedResend.serialize(),
              { skipPreflight: true, preflightCommitment: "confirmed" }
            );
            signature = resent;
            broadcast = "rpc-fallback";
            try {
              await connection.confirmTransaction(resent, "confirmed");
              confirmedSell = true;
            } catch {
              confirmedSell = false;
            }
            confirmed = confirmedSell;
            return { signature, broadcast, confirmed };
          } catch (rawErr) {
            throw new Error(
              `${errorMessage(submitErr)} · raw broadcast failed: ${errorMessage(rawErr)}`
            );
          }
        }
      }

      // signTransaction threw — only now fall back to sendTransaction, which
      // presents exactly one wallet approval.
      try {
        await attemptWalletBroadcast();
        return { signature, broadcast, confirmed };
      } catch (walletErr) {
        throw new Error(
          `${walletErrors[0] ?? "The wallet did not sign the transaction."} · ${errorMessage(walletErr)}`
        );
      }
    }

    await attemptWalletBroadcast();
    return { signature, broadcast, confirmed };
  }

  async function confirmTrade() {
    setPreviewOpen(false);
    if (DEMO_MODE) {
      notify({
        title: "Live trading disabled in demo mode",
        message:
          "MuloCoin runs on mainnet. Live trades are disabled while the dashboard is in demo mode.",
        variant: "warning",
      });
      return;
    }

    setTxLoading(true);
    try {
      const result = await withTimeout(executeTrade(), TX_TIMEOUT_MS);
      const shortSig = result.signature.slice(0, 8);
      notify({
        title: result.confirmed
          ? side === "buy"
            ? "MULO purchase confirmed"
            : "MULO sale confirmed"
          : side === "buy"
            ? "MULO purchase submitted"
            : "MULO sale submitted",
        message: result.confirmed
          ? side === "buy"
            ? "Your MULO is on its way."
            : "Your SOL is on its way."
          : `Broadcast to the network (${result.broadcast}) — confirming… ${shortSig}…`,
        variant: result.confirmed ? "success" : "info",
      });
    } catch (err) {
      notify({
        title: "Trade failed",
        message: errorMessage(err),
        variant: "error",
      });
    } finally {
      setTxLoading(false);
    }
  }

  const amountLabel = side === "buy" ? "SOL" : "MULO";
  const estUnit = side === "buy" ? "MULO" : "SOL";

  function formatFee() {
    if (fee === null) return "--";
    return side === "buy" ? formatSolShort(fee) : `${formatMulo(fee)} MULO`;
  }

  function formatEstimate(val: number | null) {
    if (val === null) return "--";
    return side === "buy" ? `${formatMulo(val)} MULO` : formatSolShort(val);
  }

  function formatEffectivePrice(val: number | null) {
    if (val === null) return "--";
    return side === "buy"
      ? `~${formatNumber(val, 4)} MULO/SOL`
      : `~${formatNumber(val, 4)} SOL/MULO`;
  }

  function formatMinReceived(val: number | null) {
    if (val === null) return "--";
    return formatEstimate(val);
  }

  const feeLabel =
    partnerFeePct > 0
      ? `Estimate buffer (${(totalFeePct * 100).toFixed(1)}% incl. ${(partnerFeePct * 100).toFixed(2)}% fee)`
      : `Estimate buffer (${(PLATFORM_FEE_PCT * 100).toFixed(0)}%)`;

  return (
    <GlassCard className="lg:sticky lg:top-20">
      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={() => setSide("buy")}
          className={`px-4 py-2 rounded-xl text-sm font-bold border transition-colors ${
            side === "buy"
              ? "border-emerald-400/60 bg-[rgba(52,211,153,0.14)] text-emerald-300"
              : "border-white/10 bg-white/5 text-muted hover:text-foreground"
          }`}
        >
          Buy MULO
        </button>
        <button
          type="button"
          onClick={() => setSide("sell")}
          className={`px-4 py-2 rounded-xl text-sm font-bold border transition-colors ${
            side === "sell"
              ? "border-red-500/50 bg-[rgba(239,68,68,0.16)] text-red-400"
              : "border-white/10 bg-white/5 text-muted hover:text-foreground"
          }`}
        >
          Sell MULO
        </button>
      </div>

      <div className="mt-5">
        <label htmlFor="trade-amount" className="muted-text text-xs font-semibold uppercase tracking-widest mb-1.5 block">
          Amount in {amountLabel}
        </label>
        <div className="flex gap-2">
          <input
            id="trade-amount"
            type="number"
            min={0}
            step="any"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            placeholder="0.0"
            className="input-dark tabular-nums"
          />
          <span className="shrink-0 inline-flex items-center px-3 rounded-xl border border-white/10 bg-white/5 text-xs font-semibold muted-text">
            {amountLabel}
          </span>
        </div>

        <div className="flex gap-1.5 mt-3">
          {quickAmounts.map((quick) => (
            <button
              key={quick}
              type="button"
              onClick={() => applyQuick(quick)}
              className="flex-1 px-2 py-1.5 rounded-lg text-[0.7rem] font-semibold border border-white/10 bg-white/5 text-muted hover:text-gold-strong hover:border-gold/40 transition-colors"
            >
              {side === "buy"
                ? `${quick} SOL`
                : `${(quick * 100).toFixed(0)}%`}
            </button>
          ))}
        </div>

        <div className="mt-5">
          <SlippageSelector value={slippage} onChange={setSlippage} />
        </div>

        <div className="mt-5 space-y-0 rounded-xl bg-white/[0.03] border border-white/5 divide-y divide-white/5 text-sm">
          <div className="flex items-center justify-between px-3 py-2.5">
            <span className="muted-text">{feeLabel}</span>
            <span className="font-semibold tabular-nums">{formatFee()}</span>
          </div>
          <div className="flex items-center justify-between px-3 py-2.5">
            <span className="muted-text">Estimated {estUnit}</span>
            <span className="font-semibold tabular-nums">
              {formatEstimate(feeAdjustedEstimate)}
            </span>
          </div>
          <div className="flex items-center justify-between px-3 py-2.5">
            <span className="muted-text">Avg. price ({avgPriceUnit})</span>
            <span className="font-semibold tabular-nums">
              {avgPrice !== null ? formatNumber(avgPrice, 4) : "--"}
            </span>
          </div>
          <div className="flex items-center justify-between px-3 py-2.5">
            <span className="muted-text">
              Minimum received (max slippage)
            </span>
            <span className="font-semibold tabular-nums">
              {formatMinReceived(minimumReceived)}
            </span>
          </div>
          <div className="flex items-center justify-between px-3 py-2.5">
            <span className="muted-text">Effective price</span>
            <span className="font-semibold tabular-nums">
              {formatEffectivePrice(effectivePrice)}
            </span>
          </div>
        </div>

        {feeAdjustedEstimate === null && parsedAmount > 0 && (
          <p className="mt-1 text-[0.68rem] muted-text text-right">
            Awaiting a verified market price
          </p>
        )}

        {fee !== null && parsedAmount > 0 && (
          <p className="mt-1.5 text-[0.62rem] muted-text text-center">
            {partnerFeePct > 0
              ? `On-chain protocol fee plus a ${(partnerFeePct * 100).toFixed(2)}% MuloCoin partner fee`
              : "On-chain protocol fee only — no MuloCoin service fee"}
          </p>
        )}

        {market.updatedAt !== null && (
          <p className="mt-1 text-[0.65rem] muted-text text-right">
            Updated {formatRelativeTime(market.updatedAt)}
          </p>
        )}

        {insufficient && (
          <p className="mt-3 text-xs text-red-400 bg-red-500/10 border border-red-500/30 rounded-lg px-3 py-2">
            Insufficient balance for this {side === "buy" ? "SOL" : "MULO"} amount.
          </p>
        )}
      </div>

      <div className="mt-5">
        <Button
          variant={side === "buy" ? "gold" : "danger"}
          size="lg"
          className="w-full"
          disabled={
            !connected ||
            !amountValid ||
            !integrationReady ||
            integrationLoading ||
            insufficient ||
            txLoading
          }
          onClick={openPreview}
        >
          {!connected
            ? "Connect Wallet to Trade"
            : txLoading
              ? "Preparing transaction..."
              : side === "buy"
                ? "Buy MULO"
                : "Sell MULO"}
        </Button>
      </div>

      <div className="mt-4 space-y-2">
        <div className="flex items-center gap-2">
          <Badge variant={integrationReady ? "green" : "amber"}>
            {integrationLoading
              ? "Checking integration..."
              : integrationReady
                ? "Trading Live"
                : "Trading Disabled"}
          </Badge>
        </div>
        {!integrationReady && (
          <p className="text-[0.7rem] muted-text leading-relaxed rounded-lg bg-white/[0.03] border border-white/5 px-3 py-2">
            {preview?.reason ??
              "Trading is not available yet. The trading integration is not configured."}
          </p>
        )}

        {integrationReady && (
          <p className="text-[0.62rem] muted-text leading-relaxed rounded-lg bg-white/[0.03] border border-white/5 px-3 py-2">
            When you approve, your wallet may show “Simulation failed” because
            MuloCoin trades on the pump.fun program, which wallets cannot
            simulate. This is expected — approve once and the trade goes
            through.
          </p>
        )}
      </div>

      {previewOpen && preview && (
        <Modal
          open={previewOpen}
          title="Transaction Preview"
          onClose={() => setPreviewOpen(false)}
        >
          <div className="space-y-3 text-sm">
            <div className="flex justify-between">
              <span className="muted-text">You {side === "buy" ? "pay" : "sell"}</span>
              <span className="font-semibold tabular-nums">
                {formatNumber(parsedAmount, 6)} {amountLabel}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="muted-text">Estimated {estUnit}</span>
              <span className="font-semibold tabular-nums">
                {formatEstimate(preview.estimatedOut)}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="muted-text">{feeLabel}</span>
              <span className="font-semibold tabular-nums">{formatFee()}</span>
            </div>
            <div className="flex justify-between">
              <span className="muted-text">
                Minimum received (max slippage)
              </span>
              <span className="font-semibold tabular-nums">
                {formatMinReceived(minimumReceived)}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="muted-text">Maximum slippage</span>
              <span className="font-semibold tabular-nums">
                {(slippage * 100).toFixed(1)}%
              </span>
            </div>
            <div className="flex justify-between">
              <span className="muted-text">Network</span>
              <span className="font-semibold">Solana Mainnet Beta</span>
            </div>
            <div className="flex justify-between">
              <span className="muted-text">Network fee (est.)</span>
              <span className="font-semibold tabular-nums">
                ~0.000005 SOL (Solana base fee)
              </span>
            </div>
            <div className="flex justify-between">
              <span className="muted-text">Fee recipients</span>
              <span className="font-semibold tabular-nums">
                {partnerFeePct > 0 ? "Trading protocol + MuloCoin" : "Trading protocol"}
              </span>
            </div>
            {quoteAge !== null && (
              <div className="flex justify-between">
                <span className="muted-text">Quote age</span>
                <span className="font-semibold tabular-nums">
                  {quoteAge < 5 ? "Fresh" : `Data ${quoteAge}s ago`}
                </span>
              </div>
            )}
          </div>
          <div className="mt-4 rounded-xl bg-amber-500/10 border border-amber-500/30 px-3 py-2.5 text-[0.72rem] leading-relaxed text-amber-200/90">
            Your wallet may show “Simulation failed” or “Unknown token” before
            you approve. That notice is expected for crypto tokens that trade on
            the pump.fun program — wallets cannot preview those balance changes.
            The transaction is valid; approve it once.
          </div>
          {txLoading && (
            <div className="mt-3 rounded-xl bg-sky-500/10 border border-sky-500/30 px-3 py-2.5 text-[0.72rem] leading-relaxed text-sky-200/90">
              Approve the transaction in your wallet — this window stays open
              for up to 3 minutes while you complete the approval.
            </div>
          )}
          <div className="mt-6 grid grid-cols-2 gap-2">
            <Button variant="ghost" onClick={() => setPreviewOpen(false)} disabled={txLoading}>
              Cancel
            </Button>
            <Button variant="gold" onClick={confirmTrade} disabled={txLoading}>
              {txLoading ? "Waiting for wallet approval..." : `Confirm ${side === "buy" ? "Buy" : "Sell"}`}
            </Button>
          </div>
        </Modal>
      )}
    </GlassCard>
  );
}