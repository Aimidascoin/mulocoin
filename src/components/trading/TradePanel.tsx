"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useWallet, useConnection } from "@solana/wallet-adapter-react";
import { useMarketData } from "@/hooks/useMarketData";
import { useTradingIntegration } from "@/hooks/useTradingIntegration";
import { useWalletConnection } from "@/hooks/useWalletConnection";
import { useBondingCurve } from "@/hooks/useBondingCurve";
import { PublicKey, Transaction } from "@solana/web3.js";
import {
  createCloseAccountInstruction,
  getAccount,
  getAssociatedTokenAddressSync,
  TOKEN_2022_PROGRAM_ID,
} from "@solana/spl-token";
import { WalletModal } from "@/components/wallet/WalletModal";
import { GlassCard } from "@/components/ui/GlassCard";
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
  formatUsd,
} from "@/lib/formatting";
import { usePrices, usdFromSol, usdFromMulo } from "@/context/prices/PriceProvider";
import { buildTradeEstimates, buyQuickAmounts } from "@/lib/trading/estimates";
import {
  executeTradeWithTimeout,
  createWalletSigner,
  createWalletSender,
  toErrorMessage,
} from "@/lib/trading/execute";
import { MULOCOIN } from "@/lib/mulocoin";
import { buildTradePreview } from "@/lib/trading";
import { MULO_MINT } from "@/lib/constants";
import { trackFunnelEvent } from "@/lib/ops/track-client";

type Side = "buy" | "sell";

// Buy presets scale to live curve reserves (see buyQuickAmounts).
const SELL_QUICK = [0.25, 0.5, 0.75, 1];
// Protocol fee component of estimates: pump.fun program fee (see
// MULOCOIN.tradingFeePct); partner fee is added from live config below.

export function TradePanel() {
  const { connected, publicKey, sendTransaction, signTransaction, wallet } = useWallet();
  const { connection } = useConnection();
  const { walletState, refresh } = useWalletConnection();
  const { prices } = usePrices();
  const { data: market } = useMarketData();
  const { data: curve } = useBondingCurve();
  const { config: integration, loading: integrationLoading } =
    useTradingIntegration();
  const { notify } = useToast();

  const [side, setSide] = useState<Side>("buy");
  const [amount, setAmount] = useState("");
  const [slippage, setSlippage] = useState<number>(MULOCOIN.defaultSlippage);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [walletModalOpen, setWalletModalOpen] = useState(false);
  const [txLoading, setTxLoading] = useState(false);
  const [reclaimAtaLamports, setReclaimAtaLamports] = useState<number | null>(null);
  const [reclaimLoading, setReclaimLoading] = useState(false);

  const priceSol = market.priceSol;
  const parsedAmount = Number(amount) || 0;
  const amountValid = parsedAmount > 0;

  const integrationReady = integration.configured;
  const partnerFeePct = integration.partnerFeeRatio;

  const totalFeePct = MULOCOIN.tradingFeePct + partnerFeePct;

  const estimates = useMemo(
    () =>
      buildTradeEstimates({
        side,
        amount: parsedAmount,
        priceSol,
        slippage,
        totalFeePct,
        partnerFeePct,
        curve:
          curve.virtualSolReserves != null && curve.virtualTokenReserves != null
            ? {
                virtualSolReserves: curve.virtualSolReserves,
                virtualTokenReserves: curve.virtualTokenReserves,
              }
            : null,
      }),
    [
      side,
      parsedAmount,
      priceSol,
      slippage,
      totalFeePct,
      partnerFeePct,
      curve.virtualSolReserves,
      curve.virtualTokenReserves,
    ]
  );

  const {
    fee,
    feeAdjustedEstimate,
    avgPrice,
    avgPriceUnit,
    minimumReceived,
    effectivePrice,
    priceImpactPct,
    curveBased,
  } = estimates;

  const amountUsd =
    parsedAmount > 0
      ? side === "buy"
        ? usdFromSol(parsedAmount, prices.solUsd)
        : usdFromMulo(parsedAmount, prices.muloUsd)
      : null;

  const estimateUsd =
    feeAdjustedEstimate !== null && feeAdjustedEstimate > 0
      ? side === "buy"
        ? usdFromMulo(feeAdjustedEstimate, prices.muloUsd)
        : usdFromSol(feeAdjustedEstimate, prices.solUsd)
      : null;

  const minReceivedUsd =
    minimumReceived !== null && minimumReceived > 0
      ? side === "buy"
        ? usdFromMulo(minimumReceived, prices.muloUsd)
        : usdFromSol(minimumReceived, prices.solUsd)
      : null;

  const feeUsd =
    fee !== null && fee > 0
      ? side === "buy" || curveBased
        ? usdFromSol(fee, prices.solUsd)
        : usdFromMulo(fee, prices.muloUsd)
      : null;

  function formatUsdValue(value: number | null): string | null {
    if (value === null || value === undefined || Number.isNaN(value) || value <= 0) {
      return null;
    }
    if (Math.abs(value) < 0.01) {
      return `≈ $${formatNumber(value, Math.abs(value) < 0.0001 ? 8 : 6)}`;
    }
    return `≈ ${formatUsd(value)}`;
  }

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
      ? // Partner fee is transferred on top of the buy amount (plus a small
        // priority/network buffer), so the wallet must cover amount * (1 + partner).
        walletState.solBalance !== null &&
        parsedAmount * (1 + partnerFeePct) + 0.0001 > walletState.solBalance
      : walletState.muloBalance !== null &&
        parsedAmount > walletState.muloBalance;

  const quickAmounts =
    side === "buy" ? buyQuickAmounts(curve.currentSol) : SELL_QUICK;

  // Curve-impact guardrails: estimates above are spot-linear, so warn when
  // a buy is large relative to the SOL actually in the curve right now.
  const largeBuyVsCurve =
    side === "buy" &&
    parsedAmount > 0 &&
    curve.currentSol !== null &&
    parsedAmount > curve.currentSol;
  const sellPresetsDisabled =
    side === "sell" &&
    (walletState.muloBalance === null || walletState.muloBalance <= 0);

  // Empty MULO token account (e.g. after selling 100%) locks ~0.002 SOL
  // rent; detect it so the user can reclaim it by closing the account.
  const checkReclaimAta = useCallback(async () => {
    if (!connected || !publicKey) {
      setReclaimAtaLamports(null);
      return;
    }
    try {
      const ata = getAssociatedTokenAddressSync(
        new PublicKey(MULO_MINT),
        publicKey,
        true,
        TOKEN_2022_PROGRAM_ID
      );
      const [acc, info] = await Promise.all([
        getAccount(connection, ata, "confirmed", TOKEN_2022_PROGRAM_ID).catch(() => null),
        connection.getAccountInfo(ata, "confirmed").catch(() => null),
      ]);
      setReclaimAtaLamports(
        acc && acc.amount.toString() === "0" && info ? info.lamports : null
      );
    } catch {
      setReclaimAtaLamports(null);
    }
  }, [connected, publicKey, connection]);

  useEffect(() => {
    const t = setTimeout(() => {
      void checkReclaimAta();
    }, 0);
    return () => clearTimeout(t);
  }, [checkReclaimAta]);

  // Funnel: count each entry into the large-vs-curve warning state once
  // (edge-triggered, payload-free counter per funnel privacy contract).
  const prevLargeBuyRef = useRef(false);
  useEffect(() => {
    if (largeBuyVsCurve && !prevLargeBuyRef.current) {
      trackFunnelEvent("trade_large_curve_warning", "/trade");
    }
    prevLargeBuyRef.current = largeBuyVsCurve;
  }, [largeBuyVsCurve]);

  function applyQuick(multiplier: number) {
    if (side === "buy") {
      // Round curve-scaled presets to micro-SOL to avoid float artifacts.
      setAmount(String(Math.round(multiplier * 1e6) / 1e6));
      return;
    }
    const balance = walletState.muloBalance ?? 0;
    setAmount(String(balance * multiplier));
  }

  function openPreview() {
    if (!amountValid) return;
    if (!connected) {
      trackFunnelEvent("trade_connect_open", "/trade");
      setWalletModalOpen(true);
      return;
    }
    if (!integrationReady) return;
    if (quoteAge !== null && quoteAge >= 30) {
      trackFunnelEvent("trade_stale_quote_preview", "/trade");
    }
    if (priceImpactPct !== null && priceImpactPct >= 5) {
      trackFunnelEvent("trade_high_impact_preview", "/trade");
    }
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

  async function reportDiagnostics(payload: Record<string, unknown>) {
    try {
      await fetch("/api/trade/diagnostics", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
        keepalive: true,
      });
    } catch {
      // reporting must never break the trade itself
    }
  }

  async function confirmTrade() {
    setPreviewOpen(false);
    if (!publicKey) {
      notify({
        title: "Trade failed",
        message: "Wallet is not connected.",
        variant: "error",
      });
      void reportDiagnostics({
        stage: "confirm-no-wallet",
        error: "Wallet is not connected.",
        connected,
        hasPublicKey: false,
        adapter: wallet?.adapter?.name ?? null,
        side,
        amount: parsedAmount,
        url: typeof window !== "undefined" ? window.location.href : null,
      });
      return;
    }

    setTxLoading(true);
    trackFunnelEvent("trade_prepare", "/trade");
    try {
      const result = await executeTradeWithTimeout({
        side,
        amount: parsedAmount,
        slippage,
        mint: MULO_MINT,
        deps: {
          connection,
          signTransaction:
            typeof signTransaction === "function"
              ? createWalletSigner(signTransaction, wallet?.adapter?.name)
              : undefined,
          sendTransaction: createWalletSender(
            sendTransaction,
            wallet?.adapter?.name
          ),
          fetch: (url: RequestInfo | URL, init?: RequestInit) =>
            fetch(url, init),
          wallet: publicKey.toBase58(),
        },
      });
      void reportDiagnostics({
        stage: "confirmed",
        error: null,
        connected,
        hasPublicKey: true,
        adapter: wallet?.adapter?.name ?? null,
        side,
        amount: parsedAmount,
        confirmed: result.confirmed,
        broadcast: result.broadcast,
        url: typeof window !== "undefined" ? window.location.href : null,
      });
      if (result.confirmed) trackFunnelEvent("trade_confirmed", "/trade");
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
      if (result.confirmed) {
        void checkReclaimAta();
        refresh();
      }
    } catch (err) {
      console.error("[trade] failed", { side, amount: parsedAmount, slippage, wallet: publicKey?.toBase58() }, err);
      void reportDiagnostics({
        stage: "failed",
        error: toErrorMessage(err),
        connected,
        hasPublicKey: true,
        adapter: wallet?.adapter?.name ?? null,
        side,
        amount: parsedAmount,
        url: typeof window !== "undefined" ? window.location.href : null,
      });
      notify({
        title: "Trade failed",
        message: toErrorMessage(err),
        variant: "error",
      });
    } finally {
      setTxLoading(false);
    }
  }

  async function reclaimAtaRent() {
    if (!publicKey || reclaimAtaLamports === null) return;
    setReclaimLoading(true);
    try {
      const ata = getAssociatedTokenAddressSync(
        new PublicKey(MULO_MINT),
        publicKey,
        true,
        TOKEN_2022_PROGRAM_ID
      );
      const tx = new Transaction().add(
        createCloseAccountInstruction(ata, publicKey, publicKey, [], TOKEN_2022_PROGRAM_ID)
      );
      tx.feePayer = publicKey;
      const { blockhash } = await connection.getLatestBlockhash("confirmed");
      tx.recentBlockhash = blockhash;
      const sig = await sendTransaction(tx, connection);
      const confirmation = await connection.confirmTransaction(sig, "confirmed");
      if (confirmation.value.err) {
        throw new Error(`Reclaim transaction failed on-chain. Tx: ${sig.slice(0, 8)}…`);
      }
      notify({
        title: "Rent reclaimed",
        message: "Closed your empty MULO account; the rent SOL is back in your wallet.",
        variant: "success",
      });
      setReclaimAtaLamports(null);
      refresh();
    } catch (err) {
      notify({
        title: "Reclaim failed",
        message: toErrorMessage(err),
        variant: "error",
      });
    } finally {
      setReclaimLoading(false);
    }
  }

  const amountLabel = side === "buy" ? "SOL" : "MULO";
  const estUnit = side === "buy" ? "MULO" : "SOL";

  function formatFee() {
    if (fee === null) return "--";
    // Curve-based sell fees are denominated in SOL (deducted from output);
    // spot-fallback sell fees remain in MULO units.
    return side === "buy" || curveBased
      ? formatSolShort(fee)
      : `${formatMulo(fee)} MULO`;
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
      ? `Estimate buffer (${Number((totalFeePct * 100).toFixed(2))}% incl. ${(partnerFeePct * 100).toFixed(2)}% fee)`
      : `Estimate buffer (${Number((MULOCOIN.tradingFeePct * 100).toFixed(2))}% protocol fee)`;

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
        {amountUsd !== null && (
          <p className="mt-1 text-[0.68rem] muted-text tabular-nums text-right">
            ≈ {formatUsd(amountUsd)}
          </p>
        )}

        <div className="flex gap-1.5 mt-3">
          {quickAmounts.map((quick) => (
            <button
              key={quick}
              type="button"
              disabled={sellPresetsDisabled}
              onClick={() => applyQuick(quick)}
              className={`flex-1 px-2 py-1.5 rounded-lg text-[0.7rem] font-semibold border border-white/10 bg-white/5 text-muted hover:text-gold-strong hover:border-gold/40 transition-colors${sellPresetsDisabled ? " opacity-40" : ""}`}
            >
              {side === "buy"
                ? `${formatSolShort(quick)} SOL`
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
            <div className="text-right">
              <span className="font-semibold tabular-nums">{formatFee()}</span>
              {formatUsdValue(feeUsd) && (
                <span className="block text-[0.62rem] muted-text tabular-nums">
                  {formatUsdValue(feeUsd)}
                </span>
              )}
            </div>
          </div>
          <div className="flex items-center justify-between px-3 py-2.5">
            <span className="muted-text">Estimated {estUnit}</span>
            <div className="text-right">
              <span className="font-semibold tabular-nums">
                {formatEstimate(feeAdjustedEstimate)}
              </span>
              {formatUsdValue(estimateUsd) && (
                <span className="block text-[0.62rem] muted-text tabular-nums">
                  {formatUsdValue(estimateUsd)}
                </span>
              )}
            </div>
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
            <div className="text-right">
              <span className="font-semibold tabular-nums">
                {formatMinReceived(minimumReceived)}
              </span>
              {formatUsdValue(minReceivedUsd) && (
                <span className="block text-[0.62rem] muted-text tabular-nums">
                  {formatUsdValue(minReceivedUsd)}
                </span>
              )}
            </div>
          </div>
          <div className="flex items-center justify-between px-3 py-2.5">
            <span className="muted-text">Effective price</span>
            <span className="font-semibold tabular-nums">
              {formatEffectivePrice(effectivePrice)}
            </span>
          </div>
          {priceImpactPct !== null && (
            <div className="flex items-center justify-between px-3 py-2.5">
              <span className="muted-text">Curve price impact</span>
              <span
                className={`font-semibold tabular-nums${
                  priceImpactPct >= 5 ? " text-amber-300" : ""
                }`}
              >
                {priceImpactPct.toFixed(2)}%
              </span>
            </div>
          )}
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

        {feeAdjustedEstimate !== null && parsedAmount > 0 && (
          <p className="mt-1.5 text-[0.62rem] muted-text text-center leading-relaxed">
            {curveBased
              ? side === "buy" && partnerFeePct > 0
                ? "Estimates use the live bonding curve minus the program fee; the partner fee is paid on top of your buy amount. Minimum received also applies your slippage setting."
                : "Estimates use the live bonding curve (virtual reserves) minus fees; minimum received also applies your slippage setting."
              : "Estimates use the spot price before curve impact — the signed transaction uses the live curve quote, protected by your slippage setting."}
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

        {largeBuyVsCurve && curve.currentSol !== null && (
          <p className="mt-3 text-xs text-amber-300 bg-amber-500/10 border border-amber-500/30 rounded-lg px-3 py-2 leading-relaxed">
            Large vs. curve: this buy ({formatSolShort(parsedAmount)} SOL) is
            bigger than all SOL currently in the curve (
            {formatSolShort(curve.currentSol)} SOL). Your average price will
            be much higher than spot — consider a smaller amount first.
          </p>
        )}

        {connected && !amountValid && integrationReady && !insufficient && (
          <p className="mt-3 text-center text-xs muted-text">
            Enter an amount in {amountLabel} to continue.
          </p>
        )}
      </div>

      <div className="mt-5">
        <Button
          variant={side === "buy" ? "gold" : "danger"}
          size="lg"
          className="w-full"
          disabled={
            txLoading ||
            (connected &&
              (!amountValid ||
                !integrationReady ||
                integrationLoading ||
                insufficient))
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
        {reclaimAtaLamports !== null && (
          <Button
            variant="ghost"
            size="sm"
            className="w-full mt-2"
            disabled={reclaimLoading}
            onClick={() => void reclaimAtaRent()}
          >
            {reclaimLoading
              ? "Reclaiming rent…"
              : `Close empty MULO account — reclaim ${formatSolShort(reclaimAtaLamports / 1_000_000_000)} SOL rent`}
          </Button>
        )}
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
              "Verifying the trading connection against mainnet right now. Live checks are on the Data Status page."}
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
              <div className="text-right">
                <span className="font-semibold tabular-nums">
                  {formatNumber(parsedAmount, 6)} {amountLabel}
                </span>
                {formatUsdValue(amountUsd) && (
                  <span className="block text-[0.62rem] muted-text tabular-nums">
                    {formatUsdValue(amountUsd)}
                  </span>
                )}
              </div>
            </div>
            <div className="flex justify-between">
              <span className="muted-text">Estimated {estUnit}</span>
              <div className="text-right">
                <span className="font-semibold tabular-nums">
                  {formatEstimate(feeAdjustedEstimate)}
                </span>
                {formatUsdValue(estimateUsd) && (
                  <span className="block text-[0.62rem] muted-text tabular-nums">
                    {formatUsdValue(estimateUsd)}
                  </span>
                )}
              </div>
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
            {priceImpactPct !== null && (
              <div className="flex justify-between">
                <span className="muted-text">Curve price impact</span>
                <span
                  className={`font-semibold tabular-nums${
                    priceImpactPct >= 5 ? " text-amber-300" : ""
                  }`}
                >
                  {priceImpactPct.toFixed(2)}%
                </span>
              </div>
            )}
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
                <span
                  className={`font-semibold tabular-nums${
                    quoteAge >= 30 ? " text-amber-300" : ""
                  }`}
                >
                  {quoteAge < 5 ? "Fresh" : `Data ${quoteAge}s ago`}
                </span>
              </div>
            )}
            {quoteAge !== null && quoteAge >= 30 && (
              <p className="rounded-xl bg-amber-500/10 border border-amber-500/30 px-3 py-2.5 text-[0.72rem] leading-relaxed text-amber-200/90">
                This preview is {quoteAge}s old — the curve price may have
                moved. Minimum-received protection applies at your slippage
                setting when the transaction executes.
              </p>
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

      <WalletModal
        open={walletModalOpen}
        onClose={() => setWalletModalOpen(false)}
      />
    </GlassCard>
  );
}