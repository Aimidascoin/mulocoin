"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useWallet, useConnection } from "@solana/wallet-adapter-react";
import { useWalletConnection } from "@/hooks/useWalletConnection";
import { useLiquidDeposits } from "@/hooks/useLiquidDeposits";
import { usePrices } from "@/context/prices/PriceProvider";
import { useToast } from "@/components/ui/toast";
import { GlassCard } from "@/components/ui/GlassCard";
import { Button } from "@/components/ui/Button";
import { formatNumber, formatSolShort, formatUsd, shortenAddress } from "@/lib/formatting";
import { buildExplorerUrl } from "@/lib/wallet/wallet-service";
import { EpochProgressPie } from "@/components/staking/EpochProgressPie";
import { WalletModal } from "@/components/wallet/WalletModal";
import { saveLiquidRecord, clearLiquidRecord, loadLiquidRecord, loadLiquidRecords, migrateLegacyLiquidRecords, resolveLiquidRecord, restoreLiquidRecordFromChain, profitPct, daysSince } from "@/lib/staking/profit-tracker";
import { basisLooksStale } from "@/lib/staking/growth";
import { getLiquidStakingRevenueConfig } from "@/lib/liquid-staking/revenue-config";
import { normalizeReferrer } from "@/lib/liquid-staking/referral";
import {
  recordGrowthSnapshot,
} from "@/lib/staking/growth-history";
import { confirmSentTransaction } from "@/lib/wallet/transaction-confirmation";
import { Transaction } from "@solana/web3.js";
import { sharedGet } from "@/lib/http/shared-get";
import { trackFunnelEvent } from "@/lib/ops/track-client";

type ProviderId = "marinade" | "jito";

/**
 * Tells the rest of the page (the growth card on /staking) that a deposit or
 * exit just changed the on-chain balances, so it can refetch instead of
 * showing a stale chart until the next reload.
 */
function announceLiquidUpdate(): void {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new Event("solminer:liquid-updated"));
  }
}

interface ProviderInfo {
  id: string;
  name: string;
  tokenSymbol: string;
  tokenMint: string;
  programId: string;
  network: string;
  status: string;
  rewardFeePct: number;
  withdrawalFeePct: number;
  instantUnstakeFeeRangePct: [number, number];
  decimals: number;
  website: string;
  docs: string;
}

interface QuoteData {
  provider: string;
  tokenSymbol: string;
  inputSol: number;
  estimatedTokenOutput: number;
  mSolPerSol: number;
  solPerMSol: number;
  ataRentSol: number;
  txFeeSol: number;
  totalCostSol: number;
  netInvestedSol: number;
  minViableSol: number;
  lastUpdated: number;
  platformFeeSol?: number;
  buybackSol?: number;
  referrerSol?: number;
  referrerAddress?: string | null;
  feeBps?: number;
  referralFeeBps?: number;
}

interface PositionData {
  wallet: string;
  provider: string;
  tokenMint: string;
  tokenBalance: number;
  solPerToken: number;
  solEquivalent: number;
  usdEquivalent: number | null;
  lastUpdated: number;
}

interface CompareProvider {
  id: ProviderId;
  name: string;
  tokenSymbol: string;
  score: number;
  rateSolPerToken: number | null;
  rewardFeePct: number;
  withdrawalFeePct: number;
  instantUnstakeFeeRangePct: [number, number];
  liquidity: "good" | "deepest";
  exitRoute: string;
  status: string;
  isRecommended: boolean;
}

interface CompareData {
  network: string;
  amountSol: number;
  recommended: CompareProvider | null;
  providers: CompareProvider[];
  margin: number;
  headline: string;
  unavailable: Array<{ id: ProviderId; error: string }>;
  lastUpdated: number;
  dataSource: string;
}

interface PositionRow {
  id: ProviderId;
  name: string;
  tokenSymbol: string;
  position: PositionData | null;
}

const PROVIDER_IDS: ProviderId[] = ["marinade", "jito"];
const SOL_PRESETS = [0.05, 0.1, 0.5, 1, 5];
const USD_PRESETS = [3, 5, 10, 25, 50, 100];

function providerMeta(id: ProviderId): { name: string; tokenSymbol: string } {
  return id === "jito"
    ? { name: "Jito", tokenSymbol: "JitoSOL" }
    : { name: "Marinade", tokenSymbol: "mSOL" };
}

export function LiquidStakingPanel({ referrer }: { referrer?: string | null }) {
  const { connected, publicKey, sendTransaction } = useWallet();
  const { connection } = useConnection();
  const { walletState } = useWalletConnection();
  const { prices } = usePrices();
  const { notify } = useToast();

  const [network, setNetwork] = useState<"mainnet-beta" | "devnet">("mainnet-beta");
  const [providerId, setProviderId] = useState<ProviderId>("marinade");
  const [provider, setProvider] = useState<ProviderInfo | null>(null);
  const [minDeposit, setMinDeposit] = useState<number>(0.01);
  const [rate, setRate] = useState<{ mSolPerSol: number; solPerMSol: number; lastUpdated: number } | null>(null);
  const [amountSolInput, setAmountSolInput] = useState<string>("1");
  const [exitAmount, setExitAmount] = useState<string>("");
  const [exitMethod, setExitMethod] = useState<"instant" | "delayed">("instant");
  const [exitQuote, setExitQuote] = useState<{ estimatedSolOutput: number; feePct: number; feeSol: number; estimatedWaitEpochs: number } | null>(null);
  const [exitLoading, setExitLoading] = useState(false);
  const [exitStatus, setExitStatus] = useState<string>("");
  const [delayedTickets, setDelayedTickets] = useState<Array<{
    ticket: string;
    amountSol: number;
    createdEpoch: number | null;
    due: boolean | null;
    dueDateIso: string | null;
  }> | null>(null);
  const [ticketsLoading, setTicketsLoading] = useState(false);
  const [ticketsError, setTicketsError] = useState<string | null>(null);
  const [claimingTicket, setClaimingTicket] = useState<string | null>(null);
  const [quote, setQuote] = useState<QuoteData | null>(null);
  const [quoteLoading, setQuoteLoading] = useState(false);
  const [txLoading, setTxLoading] = useState(false);
  const [status, setStatus] = useState<string>("");
  const [position, setPosition] = useState<PositionData | null>(null);
  const [positionLoading, setPositionLoading] = useState(false);
  const [allPositions, setAllPositions] = useState<PositionRow[]>([]);
  const [compare, setCompare] = useState<CompareData | null>(null);
  const [compareLoading, setCompareLoading] = useState(false);
  const [liquidRecord, setLiquidRecord] = useState<ReturnType<typeof loadLiquidRecord>>(null);
  const [walletModalOpen, setWalletModalOpen] = useState(false);
  const [referralDismissed, setReferralDismissed] = useState(false);

  const solPrice = prices.solUsd && prices.solUsd > 0 ? prices.solUsd : 0;
  const amountSolNum = Number(amountSolInput) || 0;
  const belowMinDeposit = amountSolNum > 0 && amountSolNum < minDeposit;
  const insufficientLiquidSol =
    connected &&
    walletState.solBalance !== null &&
    amountSolNum > walletState.solBalance;
  const exitAmountNum = Number(exitAmount) || 0;
  const exitExceedsBalance =
    connected &&
    position !== null &&
    exitAmountNum > position.tokenBalance;

  const loadProvider = useCallback(async () => {
    try {
      const res = await sharedGet(`/api/liquid-staking/provider?network=${network}&provider=${providerId}`);
      const json = await res.json();
      if (json?.success) {
        setProvider(json.data.provider);
        setRate(json.data.exchangeRate);
        if (typeof json.data.minDepositSol === "number") setMinDeposit(json.data.minDepositSol);
      }
    } catch {
      // non-fatal
    }
  }, [network, providerId]);

  // Cost basis is stored per wallet + provider. Migrate any old browser record
  // into this wallet once its balances are known, then read only this wallet's.
  const walletKey = publicKey?.toBase58() ?? null;

  // A ?ref=<wallet> link is a convenience, not a trusted input. Validate with
  // the same rules the server uses; invalid/self/blocked addresses simply mean
  // no referral, and the user can dismiss it before signing.
  const activeReferrer = useMemo(
    () => (referralDismissed ? null : normalizeReferrer(referrer, walletKey ?? "")),
    [referrer, walletKey, referralDismissed]
  );

  // Verified on-chain deposit history — shared with the staking growth card.
  const {
    byProvider: depositsByProvider,
    loading: depositsLoading,
    refresh: refreshDeposits,
  } = useLiquidDeposits();

  useEffect(() => {
    if (!walletKey) {
      const t = setTimeout(() => setLiquidRecord(null), 0);
      return () => clearTimeout(t);
    }
    // Wait for the chain read before treating a missing basis as truly missing.
    if (depositsLoading) return;
    const t = setTimeout(() => {
      const balances = {
        marinade: allPositions.find((p) => p.id === "marinade")?.position?.solEquivalent ?? 0,
        jito: allPositions.find((p) => p.id === "jito")?.position?.solEquivalent ?? 0,
      };
      migrateLegacyLiquidRecords(walletKey, balances);
      restoreLiquidRecordFromChain(walletKey, "marinade", depositsByProvider.marinade, balances.marinade);
      restoreLiquidRecordFromChain(walletKey, "jito", depositsByProvider.jito, balances.jito);
      setLiquidRecord(resolveLiquidRecord(providerId, loadLiquidRecords(walletKey)));
    }, 0);
    return () => clearTimeout(t);
  }, [walletKey, providerId, allPositions, depositsByProvider, depositsLoading]);

  useEffect(() => {
    const t = setTimeout(() => void loadProvider(), 0);
    return () => clearTimeout(t);
  }, [loadProvider]);

  // Live comparison of both providers on verified on-chain cost fields.
  const loadCompare = useCallback(async () => {
    setCompareLoading(true);
    try {
      const res = await sharedGet(
        `/api/liquid-staking/compare?network=${network}&amountSol=${amountSolNum}`
      );
      const json = await res.json();
      if (json?.success) setCompare(json.data);
    } catch {
      // non-fatal; the selected-provider card still works
    } finally {
      setCompareLoading(false);
    }
  }, [network, amountSolNum]);

  useEffect(() => {
    const t = setTimeout(() => void loadCompare(), 400);
    return () => clearTimeout(t);
  }, [loadCompare]);

  // A failed or late position request must never leave another provider's (or
  // another wallet's) balance on screen. Every request carries an id; only the
  // newest one may write to the visible position.
  const positionRequestRef = useRef(0);

  const loadPosition = useCallback(async () => {
    const wallet = connected && publicKey ? publicKey.toBase58() : null;
    const requestId = ++positionRequestRef.current;
    if (!wallet) {
      setPosition(null);
      return;
    }
    setPositionLoading(true);
    try {
      const res = await sharedGet(
        `/api/liquid-staking/position?wallet=${wallet}&network=${network}&provider=${providerId}`
      );
      const json = await res.json();
      if (requestId !== positionRequestRef.current) return;
      const data = json?.success ? (json.data as PositionData) : null;
      if (data && data.wallet === wallet && data.provider === providerId) {
        setPosition(data);
      } else {
        setPosition(null);
      }
    } catch {
      if (requestId === positionRequestRef.current) setPosition(null);
    } finally {
      if (requestId === positionRequestRef.current) setPositionLoading(false);
    }
  }, [connected, publicKey, network, providerId]);

  // Clear immediately on selection/wallet change so the old provider's numbers
  // cannot linger while the new request is in flight.
  useEffect(() => {
    positionRequestRef.current += 1;
    const t = setTimeout(() => setPosition(null), 0);
    return () => clearTimeout(t);
  }, [providerId, network, publicKey]);

  useEffect(() => {
    if (!connected || !publicKey) return;
    const t = setTimeout(() => void loadPosition(), 0);
    return () => clearTimeout(t);
  }, [connected, publicKey, loadPosition]);

  // Positions for BOTH providers, so the summary never hides one side.
  const loadAllPositions = useCallback(async () => {
    if (!connected || !publicKey) {
      setAllPositions([]);
      return;
    }
    const rows = await Promise.all(
      PROVIDER_IDS.map(async (id) => {
        const meta = providerMeta(id);
        try {
          const res = await sharedGet(
            `/api/liquid-staking/position?wallet=${publicKey.toBase58()}&network=${network}&provider=${id}`
          );
          const json = await res.json();
          return { id, ...meta, position: json?.success ? (json.data as PositionData) : null };
        } catch {
          return { id, ...meta, position: null };
        }
      })
    );
    setAllPositions(rows);
  }, [connected, publicKey, network]);

  useEffect(() => {
    const t = setTimeout(() => void loadAllPositions(), 0);
    return () => clearTimeout(t);
  }, [loadAllPositions]);

  const fetchQuote = useCallback(async () => {
    if (amountSolNum <= 0) {
      setQuote(null);
      return;
    }
    setQuoteLoading(true);
    try {
      const res = await fetch("/api/liquid-staking/quote", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          amountSol: amountSolNum,
          network,
          provider: providerId,
          wallet: walletKey ?? "",
          referrer: activeReferrer,
        }),
      });
      const json = await res.json();
      if (json?.success) setQuote(json.data);
      else setQuote(null);
    } catch {
      setQuote(null);
    } finally {
      setQuoteLoading(false);
    }
  }, [amountSolNum, network, providerId, walletKey, activeReferrer]);

  useEffect(() => {
    const t = setTimeout(() => void fetchQuote(), 400);
    return () => clearTimeout(t);
  }, [fetchQuote]);

  // Exit quote fetch
  useEffect(() => {
    const amt = Number(exitAmount) || 0;
    if (amt <= 0 || !connected || !publicKey) {
      const t = setTimeout(() => setExitQuote(null), 0);
      return () => clearTimeout(t);
    }
    let cancelled = false;
    fetch("/api/liquid-staking/exit/quote", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ wallet: publicKey.toBase58(), tokenAmount: amt, method: exitMethod, network, provider: providerId }),
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((json) => {
        if (cancelled) return;
        if (json?.success) setExitQuote(json.data);
        else setExitQuote(null);
      })
      .catch(() => { if (!cancelled) setExitQuote(null); });
    return () => { cancelled = true; };
  }, [exitAmount, exitMethod, connected, publicKey, network, providerId]);

  const handleExit = useCallback(async () => {
    if (!connected || !publicKey) {
      notify({ variant: "warning", title: "Connect wallet", message: "Connect a wallet first." });
      return;
    }
    const amt = Number(exitAmount) || 0;
    if (amt <= 0) {
      notify({ variant: "warning", title: "Amount required", message: `Enter an amount of ${provider?.tokenSymbol ?? "mSOL"}.` });
      return;
    }
    setExitLoading(true);
    setExitStatus("Preparing exit transaction…");
    try {
      const prepRes = await fetch("/api/liquid-staking/exit/prepare", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ wallet: publicKey.toBase58(), tokenAmount: amt, method: exitMethod, network, provider: providerId }),
      });
      const prepJson = await prepRes.json();
      if (!prepRes.ok || !prepJson?.success) {
        throw new Error(prepJson?.error ?? "Failed to prepare exit.");
      }
      const data = prepJson.data;

      setExitStatus("Building transaction…");
      const tx = Transaction.from(Buffer.from(data.transaction, "base64"));
      tx.feePayer = publicKey;
      if (!tx.recentBlockhash) {
        const { blockhash } = await connection.getLatestBlockhash("confirmed");
        tx.recentBlockhash = blockhash;
      }

      setExitStatus("Awaiting wallet signature…");
      const sig = await sendTransaction(tx, connection);
      setExitStatus("Confirming on-chain…");
      const confirmation = await confirmSentTransaction(connection, sig);
      if (confirmation.err) throw new Error(`Transaction rejected on-chain: ${confirmation.err}`);
      if (!confirmation.confirmed) {
        throw new Error(
          `Exit was sent but is not confirmed yet. Check signature ${sig.slice(0, 8)}… in your wallet before retrying — do not submit a second exit.`
        );
      }

      // Keep the cost basis honest after a partial exit: the remaining tokens
      // carry the same share of the original deposit. A full exit clears it.
      const record = liquidRecord ?? loadLiquidRecord(walletKey, providerId);
      const balanceBefore = position?.tokenBalance ?? 0;
      if (record && walletKey && balanceBefore > 0) {
        const remainingFraction = Math.max(0, (balanceBefore - amt) / balanceBefore);
        if (remainingFraction <= 1e-6) {
          clearLiquidRecord(walletKey, providerId);
        } else {
          saveLiquidRecord({
            ...record,
            provider: providerId,
            initialSol: record.initialSol * remainingFraction,
            initialUsd: record.initialUsd === null ? null : record.initialUsd * remainingFraction,
          }, walletKey);
        }
        setLiquidRecord(loadLiquidRecord(walletKey, providerId));
      }

      notify({
        variant: "success",
        title: "Exited",
        message:
          exitMethod === "delayed"
            ? `Delayed exit submitted — SOL arrives after the epoch wait shown in the quote. Tx: ${sig.slice(0, 8)}…`
            : `Exit submitted. Tx: ${sig.slice(0, 8)}…`,
      });
      setExitStatus(
        exitMethod === "delayed"
          ? `Delayed exit submitted. Keep this signature until the SOL arrives: ${sig}`
          : `Success. Signature: ${sig}`
      );
      await Promise.all([loadPosition(), loadAllPositions()]);
      announceLiquidUpdate();
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      notify({ variant: "error", title: "Exit failed", message: msg });
      setExitStatus(`Failed: ${msg}`);
    } finally {
      setExitLoading(false);
    }
  }, [connected, publicKey, walletKey, exitAmount, exitMethod, network, providerId, connection, sendTransaction, notify, loadPosition, loadAllPositions, provider, position, liquidRecord]);

  const fetchTickets = useCallback(async () => {
    if (!connected || !walletKey || providerId !== "marinade") {
      setDelayedTickets(null);
      return;
    }
    setTicketsLoading(true);
    setTicketsError(null);
    try {
      const res = await fetch(
        `/api/liquid-staking/exit/tickets?wallet=${encodeURIComponent(walletKey)}&network=${network}`
      );
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.success) {
        throw new Error(json?.error ?? `Failed to load tickets (${res.status})`);
      }
      setDelayedTickets(json.data.tickets ?? []);
    } catch (e) {
      setTicketsError(e instanceof Error ? e.message : String(e));
    } finally {
      setTicketsLoading(false);
    }
  }, [connected, walletKey, providerId, network]);

  useEffect(() => {
    const t = setTimeout(() => {
      void fetchTickets();
    }, 0);
    return () => clearTimeout(t);
  }, [fetchTickets]);

  async function claimTicket(ticket: string) {
    if (!publicKey) return;
    setClaimingTicket(ticket);
    setExitStatus("Preparing claim transaction…");
    try {
      const res = await fetch("/api/liquid-staking/exit/claim/prepare", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ wallet: publicKey.toBase58(), ticket, network }),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.success) {
        throw new Error(json?.error ?? `Claim prepare failed (${res.status})`);
      }
      const tx = Transaction.from(Buffer.from(json.data.transaction, "base64"));
      setExitStatus("Awaiting wallet signature…");
      const sig = await sendTransaction(tx, connection);
      setExitStatus("Confirming on-chain…");
      const confirmation = await confirmSentTransaction(connection, sig);
      if (confirmation.err) throw new Error(`Transaction rejected on-chain: ${confirmation.err}`);
      if (!confirmation.confirmed) {
        throw new Error(
          `Claim was sent but is not confirmed yet. Check signature ${sig.slice(0, 8)}… before retrying.`
        );
      }
      notify({
        variant: "success",
        title: "Claimed",
        message: `SOL returned to your wallet. Tx: ${sig.slice(0, 8)}…`,
      });
      setExitStatus(`Claimed. Signature: ${sig}`);
      await Promise.all([loadPosition(), loadAllPositions(), fetchTickets()]);
      announceLiquidUpdate();
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      notify({ variant: "error", title: "Claim failed", message: msg });
      setExitStatus(`Claim failed: ${msg}`);
    } finally {
      setClaimingTicket(null);
    }
  }

  // Disclosed before the user signs. The total fee never changes; a verified
  // referral only reallocates a share of that same fee and is paid directly in
  // this transaction. Nothing is charged when the user withdraws.
  const revenueConfig = getLiquidStakingRevenueConfig();
  const feePct = revenueConfig.enabled ? revenueConfig.feePct : 0;
  const referralShare = activeReferrer ? revenueConfig.referralShare : 0;
  // Round the disclosed percentages so binary floating point never surfaces as
  // e.g. "0.07500000000000001%" in the pre-sign disclosure.
  const roundPct = (n: number) => Number(n.toFixed(6));
  const referralFeePct = roundPct(feePct * referralShare);
  const remainingFeePct = roundPct(feePct - referralFeePct);
  const buybackPct = roundPct(remainingFeePct * revenueConfig.buybackShare);
  const treasuryPct = roundPct(remainingFeePct - buybackPct);
  const estimatedFeeSol = amountSolNum > 0 ? (amountSolNum * feePct) / 100 : 0;
  const estimatedReferrerSol = amountSolNum > 0 ? (amountSolNum * referralFeePct) / 100 : 0;
  const buybackIsSeparate = revenueConfig.buybackAddress !== revenueConfig.treasuryAddress;

  const handleDeposit = useCallback(async () => {
    if (!connected || !publicKey) {
      notify({ variant: "warning", title: "Connect wallet", message: "Connect a wallet first." });
      return;
    }
    if (amountSolNum <= 0) {
      notify({ variant: "warning", title: "Amount required", message: "Enter an amount of SOL." });
      return;
    }
    let txSent = false;
    setTxLoading(true);
    setStatus("Preparing deposit transaction…");
    try {
      const prepRes = await fetch("/api/liquid-staking/deposit/prepare", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          amountSol: amountSolNum,
          wallet: publicKey.toBase58(),
          network,
          provider: providerId,
          referrer: activeReferrer,
        }),
      });
      const prepJson = await prepRes.json();
      if (!prepRes.ok || !prepJson?.success) {
        throw new Error(prepJson?.error ?? "Failed to prepare deposit.");
      }
      const data = prepJson.data;

      setStatus("Building transaction…");
      const tx = Transaction.from(Buffer.from(data.transaction, "base64"));
      tx.feePayer = publicKey;
      if (!tx.recentBlockhash) {
        const { blockhash } = await connection.getLatestBlockhash("confirmed");
        tx.recentBlockhash = blockhash;
      }

      setStatus("Awaiting wallet signature…");
      trackFunnelEvent("stake_prepare", "/staking");
      const sig = await sendTransaction(tx, connection);
      txSent = true;
      setStatus("Confirming on-chain…");
      const confirmation = await confirmSentTransaction(connection, sig);
      if (confirmation.err) {
        throw new Error(`Transaction rejected on-chain: ${confirmation.err}`);
      }
      if (!confirmation.confirmed) {
        throw new Error(
          `Deposit was sent but is not confirmed yet. Check signature ${sig.slice(0, 8)}… in your wallet before retrying — do not send a second deposit.`
        );
      }

      trackFunnelEvent("stake_confirmed", "/staking");

      // Signature is final: record the basis before any optional balance check.
      // A verify hiccup must never lose the deposit record or make a settled
      // deposit look like a failure.
      const prev = liquidRecord ?? loadLiquidRecord(walletKey, providerId);
      saveLiquidRecord({
        provider: providerId,
        initialSol: (prev?.initialSol ?? 0) + amountSolNum,
        initialUsd: (prev?.initialUsd ?? 0) + (solPrice > 0 ? amountSolNum * solPrice : 0) || null,
        date: prev?.date ?? Date.now(),
      }, walletKey);
      setLiquidRecord(loadLiquidRecord(walletKey, providerId));

      setStatus("Checking balance…");
      let receivedTokens: number | null = null;
      try {
        const verifyRes = await fetch("/api/liquid-staking/deposit/verify", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ signature: sig, wallet: publicKey.toBase58(), network, provider: providerId }),
        });
        const verifyJson = await verifyRes.json();
        if (verifyRes.ok && verifyJson?.success) {
          const balance = Number(verifyJson?.data?.tokenBalance);
          if (Number.isFinite(balance) && balance > 0) receivedTokens = balance;
        }
      } catch {
        // Best effort — the position reload below reads the same on-chain state.
      }

      notify({
        variant: receivedTokens === null ? "warning" : "success",
        title: receivedTokens === null ? "Deposit confirmed" : "Deposited",
        message:
          receivedTokens === null
            ? `On-chain deposit confirmed (${sig.slice(0, 8)}…). Balance check is temporarily unavailable; it will refresh automatically.`
            : `Received ~${formatNumber(receivedTokens, 6)} ${provider?.tokenSymbol ?? "mSOL"}. Tx: ${sig.slice(0, 8)}…`,
      });
      setStatus(
        `Success. Signature: ${sig}` +
          (activeReferrer
            ? ` · Referral paid in this transaction: ${formatNumber(estimatedReferrerSol, 9)} SOL to ${activeReferrer}`
            : "")
      );
      await Promise.all([loadPosition(), loadAllPositions()]);
      announceLiquidUpdate();
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      notify({
        variant: "error",
        title: txSent ? "Deposit sent — check status" : "Deposit failed",
        message: msg,
      });
      setStatus(`Failed: ${msg}`);
    } finally {
      setTxLoading(false);
    }
  }, [connected, publicKey, walletKey, amountSolNum, network, providerId, connection, sendTransaction, notify, provider, loadPosition, loadAllPositions, solPrice, liquidRecord, activeReferrer, estimatedReferrerSol]);

  const solPriceUsd = solPrice > 0 ? solPrice : 0;
  const tokenSymbol = provider?.tokenSymbol ?? providerMeta(providerId).tokenSymbol;
  const depositsForProvider = useMemo(
    () => depositsByProvider[providerId] ?? [],
    [depositsByProvider, providerId]
  );

  const positionSol = position?.solEquivalent ?? 0;

  // Record one real daily balance snapshot per wallet/provider so the main
  // staking page's growth graph has honest intermediate points. Nothing is
  // rendered here — growth is shown once, on the main page.
  const snapshotKey = publicKey ? `${publicKey.toBase58()}:${providerId}` : null;
  useEffect(() => {
    if (!snapshotKey || positionSol <= 0) return;
    recordGrowthSnapshot(snapshotKey, positionSol);
  }, [snapshotKey, positionSol]);



  const staleBasis =
    liquidRecord && position
      ? basisLooksStale(liquidRecord.initialSol, position.solEquivalent)
      : false;

  const hasAnyLiquidPosition = useMemo(
    () => allPositions.some((p) => (p.position?.tokenBalance ?? 0) > 0),
    [allPositions]
  );

  return (
    <GlassCard className="space-y-4" id="liquid-staking">
      <div className="flex items-start justify-between gap-3 flex-wrap">
        <div>
          <span className="text-[0.65rem] font-black tracking-[0.25em] text-gold">LIQUID STAKING</span>
          <h2 className="text-lg font-bold text-foreground mt-1">Stake SOL, receive {tokenSymbol}</h2>
          <p className="text-xs muted-text mt-1">
            {provider?.name ?? providerMeta(providerId).name} — compare verified fees, exit routes and live rates, then deposit with your own wallet.
            Non-custodial; SOLMINER never holds your SOL.
          </p>
        </div>
        <div className="flex items-center gap-2">
          {!connected && (
            <button
              type="button"
              onClick={() => setWalletModalOpen(true)}
              className="rounded-lg border border-gold/40 bg-gold/10 px-2 py-1 text-xs font-semibold text-gold transition hover:bg-gold/20"
            >
              Connect wallet
            </button>
          )}
          <select
            value={providerId}
            onChange={(e) => setProviderId(e.target.value as ProviderId)}
            className="rounded-lg border border-white/10 bg-white/[0.03] px-2 py-1 text-xs text-foreground"
          >
            <option value="marinade">Marinade (mSOL)</option>
            <option value="jito">Jito (JitoSOL)</option>
          </select>
          <select
            value={network}
            onChange={(e) => setNetwork(e.target.value as "mainnet-beta" | "devnet")}
            className="rounded-lg border border-white/10 bg-white/[0.03] px-2 py-1 text-xs text-foreground"
          >
            <option value="mainnet-beta">Mainnet</option>
            <option value="devnet">Devnet</option>
          </select>
        </div>
      </div>

      {network === "devnet" && (
        <div className="rounded-xl border border-amber-500/30 bg-amber-500/5 p-3 text-xs text-amber-300">
          Devnet mode — testing only. Tokens have no real value.
        </div>
      )}

      {/* Live provider comparison + scored recommendation */}
      {compare && compare.providers.length > 0 && (
        <div className="rounded-xl border border-white/10 bg-white/[0.02] p-3 space-y-2">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div className="text-sm font-semibold text-foreground">Choose your provider</div>
            <div className="text-[0.65rem] muted-text">
              {compare.providers.length} provider{compare.providers.length === 1 ? "" : "s"} · live on-chain
              {compareLoading ? " · refreshing…" : ""}
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-[0.7rem]">
              <thead>
                <tr className="muted-text">
                  <th className="py-1 pr-3 font-semibold">Provider</th>
                  <th className="py-1 pr-3 font-semibold">Token</th>
                  <th className="py-1 pr-3 font-semibold">Rate (SOL/token)</th>
                  <th className="py-1 pr-3 font-semibold">Reward fee</th>
                  <th className="py-1 pr-3 font-semibold">Exit fee</th>
                  <th className="py-1 pr-3 font-semibold">Exit route</th>
                  <th className="py-1 pr-3 font-semibold">Status</th>
                  <th className="py-1 font-semibold"><span className="sr-only">Action</span></th>
                </tr>
              </thead>
              <tbody>
                {compare.providers.map((p) => {
                  const selected = p.id === providerId;
                  return (
                    <tr key={p.id} className={selected ? "text-foreground" : "text-foreground/80"}>
                      <td className="py-1 pr-3 font-semibold whitespace-nowrap">
                        {p.isRecommended ? <span className="text-gold">★ </span> : null}
                        {p.name}
                        <span className="ml-1.5 rounded-full border border-white/10 px-1.5 py-0.5 text-[0.55rem] muted-text">
                          {p.score}/100
                        </span>
                      </td>
                      <td className="py-1 pr-3 font-mono">{p.tokenSymbol}</td>
                      <td className="py-1 pr-3 whitespace-nowrap">
                        {p.rateSolPerToken !== null ? (
                          <span title="Read from the on-chain stake-pool account">
                            {formatNumber(p.rateSolPerToken, 4)} <span className="text-emerald-400">✓</span>
                          </span>
                        ) : (
                          "—"
                        )}
                      </td>
                      <td className="py-1 pr-3">{p.rewardFeePct.toFixed(2)}%</td>
                      <td className="py-1 pr-3">{p.withdrawalFeePct.toFixed(2)}%</td>
                      <td className="py-1 pr-3 whitespace-nowrap">{p.exitRoute}</td>
                      <td className="py-1 pr-3">
                        <span className="text-emerald-400">{p.status}</span>
                      </td>
                      <td className="py-1">
                        <button
                          type="button"
                          onClick={() => setProviderId(p.id)}
                          className={`rounded-full border px-2 py-0.5 text-[0.6rem] font-semibold transition-colors ${
                            selected
                              ? "border-gold/50 text-gold bg-gold/10"
                              : "border-white/10 text-foreground/80 hover:border-white/25"
                          }`}
                        >
                          {selected ? "Selected" : "Select"}
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <div className="text-[0.6rem] muted-text">
            Rates are read from each provider&rsquo;s on-chain stake-pool account. The exit-fee column is the delayed-withdrawal fee;
            instant exits use the pool&rsquo;s dynamic fee. Scores weight reward fee 45%, delayed exit 20%, instant exit 20%, liquidity 15%.
          </div>
          {compare.recommended && (
            <div className="rounded-lg border border-gold/30 bg-gold/5 p-2 text-xs text-foreground/90">
              {compare.headline}{" "}
              <button
                type="button"
                onClick={() => setProviderId(compare.recommended!.id)}
                className="font-semibold text-gold underline decoration-gold/40 underline-offset-2"
              >
                Use {compare.recommended.name}
              </button>
            </div>
          )}
          {compare.unavailable.length > 0 && (
            <div className="text-[0.65rem] text-amber-300">
              Unavailable right now: {compare.unavailable.map((u) => u.id).join(", ")}.
            </div>
          )}
        </div>
      )}

      <div className="text-xs muted-text">
        Exchange rate: 1 {tokenSymbol} = {formatNumber(rate?.solPerMSol ?? 0, 6)} SOL
        {rate ? ` · updated ${new Date(rate.lastUpdated).toLocaleTimeString()}` : " (loading…)"}
      </div>

      <div className="flex items-center gap-2">
        <span className="text-xs muted-text">SOL</span>
        <input
          type="number"
          min={minDeposit}
          step="0.01"
          value={amountSolInput}
          onChange={(e) => setAmountSolInput(e.target.value)}
          className="flex-1 rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2 text-sm text-foreground"
        />
      </div>

      {/* SOL presets — the protocol minimum is a SOL amount, so these are exact */}
      <div className="flex flex-wrap gap-1.5">
        {SOL_PRESETS.map((sol) => (
          <button
            key={sol}
            type="button"
            onClick={() => setAmountSolInput(String(sol))}
            className={`px-2.5 py-1 rounded-full text-[0.65rem] font-semibold border transition-colors ${
              Math.abs(amountSolNum - sol) < 0.0001
                ? "border-gold text-gold bg-gold/10"
                : "border-white/10 text-foreground/80 hover:border-white/20"
            }`}
          >
            {sol} SOL
          </button>
        ))}
      </div>

      {/* USD presets for people who think in dollars */}
      {solPriceUsd > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {USD_PRESETS.map((usd) => {
            const sol = usd / solPriceUsd;
            return (
              <button
                key={usd}
                type="button"
                onClick={() => setAmountSolInput(sol.toFixed(4))}
                className={`px-2.5 py-1 rounded-full text-[0.65rem] font-semibold border transition-colors ${
                  Math.abs(amountSolNum - sol) < 0.001
                    ? "border-gold text-gold bg-gold/10"
                    : "border-white/10 text-foreground/80 hover:border-white/20"
                }`}
              >
                ${usd}
              </button>
            );
          })}
        </div>
      )}

      <div className="text-xs muted-text">
        ≈ {formatNumber(amountSolNum, 6)} SOL
        {solPriceUsd > 0 ? ` (${formatUsd(amountSolNum * solPriceUsd)})` : ""}
        {" · "}minimum {formatNumber(minDeposit, 4)} SOL
        {solPriceUsd > 0 ? ` (${formatUsd(minDeposit * solPriceUsd)})` : ""}
      </div>

      {belowMinDeposit && (
        <div className="text-xs text-red-400">
          Below the {formatNumber(minDeposit, 4)} SOL provider minimum — increase the amount.
        </div>
      )}
      {insufficientLiquidSol && (
        <div className="text-xs text-red-400">
          Insufficient liquid SOL for this amount.
        </div>
      )}

      {quote && (
        <div className="rounded-xl border border-white/10 bg-white/[0.02] p-3 space-y-1 text-xs">
          <div className="flex justify-between"><span className="muted-text">You receive</span><span className="font-semibold text-foreground">{formatNumber(quote.estimatedTokenOutput, 6)} {tokenSymbol}</span></div>
          <div className="flex justify-between"><span className="muted-text">Receipt-account rent (if new)</span><span className="text-foreground">{formatNumber(quote.ataRentSol, 6)} SOL</span></div>
          <div className="flex justify-between"><span className="muted-text">Network fee</span><span className="text-foreground">{formatNumber(quote.txFeeSol, 6)} SOL</span></div>
          <div className="flex justify-between"><span className="muted-text">Net invested</span><span className="text-foreground">{formatNumber(quote.netInvestedSol, 6)} SOL</span></div>
          {typeof quote.feeBps === "number" && quote.feeBps > 0 && (
            <div className="flex justify-between"><span className="muted-text">Platform fee</span><span className="text-foreground">{formatNumber(quote.platformFeeSol ?? 0, 9)} SOL</span></div>
          )}
          <div className="flex justify-between"><span className="muted-text">Min viable</span><span className="text-foreground">{formatNumber(quote.minViableSol, 4)} SOL</span></div>
          <div className="text-[0.6rem] muted-text italic">
            Tokens are an estimate at the live protocol rate; the confirmed position records what the chain actually minted.
          </div>
        </div>
      )}

      {activeReferrer && (
        <div className="rounded-xl border border-emerald-400/30 bg-emerald-400/[0.05] p-3 space-y-1">
          <div className="flex items-center justify-between text-xs">
            <span className="font-semibold text-emerald-300">Referral applied</span>
            <button
              type="button"
              onClick={() => setReferralDismissed(true)}
              className="text-[0.65rem] text-foreground/60 underline hover:text-foreground"
            >
              Remove
            </button>
          </div>
          <div className="text-[0.65rem] text-foreground/80 break-all font-mono" title={activeReferrer}>
            {activeReferrer}
          </div>
          <div className="text-[0.65rem] text-foreground/70">
            At this amount, ≈ {formatNumber(estimatedReferrerSol, 9)} SOL goes to this wallet out of the fee below —
            paid in the same transaction you sign. No later payout, no custody.
          </div>
        </div>
      )}

      {/* Upfront, plain-English fee disclosure — shown before the wallet signs. */}
      <div className="rounded-xl border border-gold/25 bg-gold/[0.04] p-3 space-y-1">
        <div className="flex items-center justify-between text-xs">
          <span className="font-semibold text-gold">MuloCoin platform fee</span>
          <span className="font-semibold text-foreground tabular-nums">{feePct}% of your deposit</span>
        </div>
        <div className="text-[0.65rem] text-foreground/70">
          Added on top of the amount above — the full amount is staked for you. Estimated fee:{" "}
          <span className="font-semibold tabular-nums text-foreground">
            {feePct > 0 ? `${formatNumber(estimatedFeeSol, 6)} SOL` : "none"}
          </span>
          .
        </div>
        {feePct > 0 && activeReferrer && (
          <div className="text-[0.65rem] text-foreground/70">
            Of that {feePct}%, <span className="font-semibold text-foreground">{referralFeePct}%</span> ({revenueConfig.referralShare * 100}% of the fee) is paid directly to the referrer above;{" "}
            {buybackIsSeparate ? (
              <>
                <span className="font-semibold text-foreground">{buybackPct}%</span> to the MULO buyback wallet and{" "}
                <span className="font-semibold text-foreground">{treasuryPct}%</span> to the platform.
              </>
            ) : (
              <>
                the remaining <span className="font-semibold text-foreground">{remainingFeePct}%</span> funds the
                platform and its MULO buyback allocation.
              </>
            )}
          </div>
        )}
        {feePct > 0 && !activeReferrer && buybackIsSeparate && (
          <div className="text-[0.65rem] text-foreground/70">
            Of that {feePct}%, <span className="font-semibold text-foreground">{buybackPct}%</span> goes to the MULO buyback
            wallet (to buy and burn MULO); the rest pays for the platform.
          </div>
        )}
        <div className="text-[0.62rem] muted-text italic">
          One transaction, signed by your wallet. A referral share is transferred in that same transaction — we never
          hold it or pay it later. No fee is charged when you withdraw, and we never hold your funds.
        </div>
      </div>

      {connected && publicKey && (
        <div className="rounded-xl border border-white/10 bg-white/[0.02] p-3 space-y-2">
          <div className="text-xs font-semibold text-foreground">Invite a friend</div>
          <p className="text-[0.65rem] muted-text">
            Share your link. When a friend stakes, {revenueConfig.referralShare * 100}% of their{" "}
            {feePct}% deposit fee is paid straight to your wallet inside their own transaction —
            no claim, no custody, no later payout.
          </p>
          <button
            type="button"
            onClick={() => {
              const link = `${window.location.origin}/staking?ref=${publicKey.toBase58()}`;
              void navigator.clipboard
                .writeText(link)
                .then(() =>
                  notify({ variant: "success", title: "Referral link copied", message: link })
                )
                .catch(() =>
                  notify({ variant: "warning", title: "Copy failed — link below", message: link })
                );
            }}
            className="rounded-full border border-gold/30 bg-gold/5 px-3 py-1.5 text-[0.7rem] font-semibold text-gold-strong hover:bg-gold/10"
          >
            Copy my referral link
          </button>
        </div>
      )}

      {quoteLoading && <div className="text-xs muted-text">Loading quote…</div>}

      <Button
        onClick={() => {
          if (!connected) {
            trackFunnelEvent("stake_connect_open", "/staking");
            setWalletModalOpen(true);
            return;
          }
          void handleDeposit();
        }}
        disabled={
          txLoading ||
          (connected &&
            (amountSolNum <= 0 || belowMinDeposit || insufficientLiquidSol))
        }
        variant="gold"
      >
        {txLoading ? "Processing…" : connected ? `Deposit → ${tokenSymbol}` : "Connect wallet to deposit"}
      </Button>

      {status && <div className="text-xs muted-text break-words">{status}</div>}

      {connected && publicKey && (
        <div className="text-xs muted-text">
          Wallet: {shortenAddress(publicKey.toBase58())}
          {walletState.solBalance !== null ? ` · ${formatSolShort(walletState.solBalance)} liquid` : ""}
        </div>
      )}

      {position && (
        <div className="rounded-xl border border-white/10 bg-white/[0.02] p-3 space-y-1 text-xs">
          <div className="text-sm font-semibold text-foreground mb-1">Your {tokenSymbol} position</div>
          <div className="flex justify-between"><span className="muted-text">Balance</span><span className="font-semibold text-foreground">{formatNumber(position.tokenBalance, 6)} {tokenSymbol}</span></div>
          <div className="flex justify-between"><span className="muted-text">SOL equivalent</span><span className="text-foreground">{formatNumber(position.solEquivalent, 6)} SOL{solPriceUsd > 0 ? ` (${formatUsd(position.solEquivalent * solPriceUsd)})` : ""}</span></div>
          <div className="flex justify-between"><span className="muted-text">Exchange rate</span><span className="text-foreground">1 {tokenSymbol} = {formatNumber(position.solPerToken, 6)} SOL</span></div>
        </div>
      )}

      {/* Growth is shown once, on the main staking page, to avoid duplicate graphs. */}
      {positionLoading && <div className="text-xs muted-text">Loading position…</div>}

      {position && position.tokenBalance > 0 && (
        <div className="rounded-xl border border-white/10 bg-white/[0.02] p-3 space-y-2">
          <div className="text-sm font-semibold text-foreground">Exit (unstake {tokenSymbol})</div>
          <div className="flex items-center gap-2">
            <span className="text-xs muted-text">{tokenSymbol}</span>
            <input
              type="number"
              min={0.000001}
              step="0.1"
              value={exitAmount}
              onChange={(e) => setExitAmount(e.target.value)}
              className="flex-1 rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2 text-sm text-foreground"
            />
            <select
              value={exitMethod}
              onChange={(e) => setExitMethod(e.target.value as "instant" | "delayed")}
              className="rounded-lg border border-white/10 bg-white/[0.03] px-2 py-1 text-xs text-foreground"
            >
              <option value="instant">Instant</option>
              <option value="delayed">Delayed</option>
            </select>
            <button
              type="button"
              onClick={() => setExitAmount(String(position.tokenBalance))}
              className="rounded-lg border border-white/10 px-2 py-1 text-[0.65rem] font-semibold text-foreground/80 hover:border-white/25"
            >
              Max
            </button>
          </div>
          {exitQuote && (
            <div className="text-xs space-y-0.5">
              <div className="flex justify-between"><span className="muted-text">Est. SOL received</span><span className="text-foreground">{formatNumber(exitQuote.estimatedSolOutput, 6)} SOL</span></div>
              <div className="flex justify-between"><span className="muted-text">Fee</span><span className="text-foreground">{exitQuote.feePct}% ({formatNumber(exitQuote.feeSol, 6)} SOL)</span></div>
              <div className="flex justify-between"><span className="muted-text">Wait</span><span className="text-foreground">{exitQuote.estimatedWaitEpochs === 0 ? "instant" : `~${exitQuote.estimatedWaitEpochs} epochs`}</span></div>
            </div>
          )}
          <div className="text-[0.65rem] muted-text leading-relaxed">
            {exitMethod === "instant"
              ? "Instant: paid from pool liquidity now; the dynamic pool fee is shown above."
              : providerId === "jito"
                ? "Delayed (Jito): creates a stake account in your wallet that matures after the epoch wait — then withdraw it from Your positions on the staking page."
                : "Delayed: SOL arrives after the pool epoch delay (1 epoch ≈ 2 days; see quote wait) — then claim it in Delayed exits below. Keep the signature to track it."}
          </div>
          {exitExceedsBalance && (
            <div className="text-xs text-red-400">
              Insufficient {tokenSymbol} balance for this exit amount.
            </div>
          )}
          <Button
            onClick={() => {
              if (!connected) {
                trackFunnelEvent("stake_connect_open", "/staking");
                setWalletModalOpen(true);
                return;
              }
              void handleExit();
            }}
            disabled={
              exitLoading ||
              (connected && (exitAmountNum <= 0 || exitExceedsBalance))
            }
            variant="ghost"
          >
            {exitLoading
              ? "Processing…"
              : connected
                ? "Exit"
                : "Connect wallet to exit"}
          </Button>
          {exitStatus && <div className="text-xs muted-text break-words">{exitStatus}</div>}
        </div>
      )}

      {providerId === "marinade" && connected && (
        <div className="rounded-xl border border-white/10 bg-white/[0.02] p-3 space-y-2">
          <div className="flex items-center justify-between">
            <div className="text-sm font-semibold text-foreground">Delayed exits (tickets)</div>
            <button
              type="button"
              onClick={() => void fetchTickets()}
              disabled={ticketsLoading}
              className="rounded-lg border border-white/10 px-2 py-1 text-[0.65rem] font-semibold text-foreground/80 hover:border-white/25"
            >
              {ticketsLoading ? "Loading…" : "Refresh"}
            </button>
          </div>
          {ticketsError && <div className="text-xs text-red-400">{ticketsError}</div>}
          {!ticketsLoading && delayedTickets?.length === 0 && (
            <div className="text-xs muted-text">No delayed unstake tickets for this wallet.</div>
          )}
          {delayedTickets?.map((t) => (
            <div key={t.ticket} className="flex items-center justify-between gap-2 text-xs">
              <span className="text-foreground font-semibold tabular-nums">
                {formatNumber(t.amountSol, 6)} SOL
              </span>
              <span className={t.due ? "text-emerald-400" : "muted-text"}>
                {t.due
                  ? t.dueDateIso
                    ? `Due ${t.dueDateIso.slice(0, 10)} · claimable`
                    : "Due now · claimable"
                  : t.dueDateIso
                    ? `Due ${t.dueDateIso.slice(0, 10)}`
                    : "Waiting"}
              </span>
              <Button
                size="sm"
                variant="gold"
                disabled={!t.due || claimingTicket === t.ticket}
                onClick={() => void claimTicket(t.ticket)}
              >
                {claimingTicket === t.ticket ? "Claiming…" : "Claim"}
              </Button>
            </div>
          ))}
          <div className="text-[0.65rem] muted-text">
            Delayed Marinade exits appear here once you order them; claim
            sends the SOL to your wallet after the epoch wait.
          </div>
        </div>
      )}

      {liquidRecord && position && (
        <div className="rounded-xl border border-white/10 bg-white/[0.02] p-3 space-y-1 text-xs">
          <div className="text-sm font-semibold text-foreground mb-1">Profit tracker ({tokenSymbol})</div>
          <div className="flex justify-between"><span className="muted-text">Initial deposit</span><span className="text-foreground">{formatNumber(liquidRecord.initialSol, 6)} SOL{liquidRecord.initialUsd ? ` (${formatUsd(liquidRecord.initialUsd)})` : ""}</span></div>
          <div className="flex justify-between"><span className="muted-text">Current value</span><span className="text-foreground">{formatNumber(position.solEquivalent, 6)} SOL{solPriceUsd > 0 ? ` (${formatUsd(position.solEquivalent * solPriceUsd)})` : ""}</span></div>
          <div className="flex justify-between"><span className="muted-text">Gain</span><span className="text-foreground">{formatNumber(position.solEquivalent - liquidRecord.initialSol, 6)} SOL ({profitPct(liquidRecord.initialSol, position.solEquivalent)?.toFixed(2) ?? "—"}%)</span></div>
          <div className="flex justify-between"><span className="muted-text">Days staked</span><span className="text-foreground">{daysSince(liquidRecord.date).toFixed(1)}</span></div>
          {staleBasis && (
            <div className="text-amber-300/90 text-[0.6rem]">
              ⚠ Saved deposit amount doesn&rsquo;t match this wallet&rsquo;s balance. It may belong
              to another wallet or be an old record; this gain reading may be wrong.
            </div>
          )}
          {/* Always offered with the tracker (not only when stale) so a wrong
              browser-saved basis can be cleared without hunting for a warning. */}
          <button
            type="button"
            title="Clears only this browser's saved deposit amount. Your tokens on the blockchain are untouched."
            onClick={() => {
              if (!walletKey) return;
              clearLiquidRecord(walletKey, providerId);
              setLiquidRecord(null);
              notify({
                variant: "info",
                title: "Saved record cleared",
                message: "Only this browser's deposit note was removed. Your staked tokens are unchanged.",
              });
            }}
            className="rounded-lg border border-amber-300/30 px-2 py-1 font-semibold text-amber-200/90 hover:border-amber-300/60"
          >
            Forget saved record
          </button>
          <div className="text-[0.6rem] muted-text italic">Measured from the local record + live exchange rate. Not an accounting statement.</div>
        </div>
      )}

      {/* Verified on-chain deposit history for the selected provider */}
      <div className="rounded-xl border border-white/10 bg-white/[0.02] p-3 space-y-2">
        <div className="flex items-center justify-between gap-2">
          <div className="text-sm font-semibold text-foreground">Recent on-chain deposits ({tokenSymbol})</div>
          <button
            type="button"
            onClick={refreshDeposits}
            className="text-[0.6rem] font-semibold uppercase tracking-widest text-gold-strong hover:text-foreground"
          >
            Refresh
          </button>
        </div>
        {!connected || !publicKey ? (
          <div className="text-xs muted-text">Connect a wallet to see its deposit history.</div>
        ) : depositsLoading ? (
          <div className="text-xs muted-text">Reading on-chain deposit history…</div>
        ) : depositsForProvider.length === 0 ? (
          <div className="text-xs muted-text">
            No verified {tokenSymbol} deposit found in this wallet&rsquo;s recent history.
          </div>
        ) : (
          <div className="space-y-1.5">
            {depositsForProvider.map((deposit) => (
              <div key={deposit.signature} className="flex items-center justify-between gap-2 text-xs">
                <div className="text-foreground">{new Date(deposit.blockTimeMs).toLocaleString()}</div>
                <div className="text-right muted-text">
                  {formatNumber(deposit.depositedSol, 6)} SOL → {formatNumber(deposit.tokensReceived, 6)} {tokenSymbol}
                  <div>
                    <a
                      href={buildExplorerUrl("transaction", deposit.signature)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-gold-strong underline decoration-dotted hover:text-foreground"
                    >
                      tx {deposit.signature.slice(0, 8)}…
                    </a>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
        <div className="text-[0.6rem] muted-text italic">
          Reconstructed from your wallet&rsquo;s own signed transactions on Solana mainnet. Network fees and
          token-account rent are excluded from the deposited amount.
        </div>
      </div>

      {/* Cross-provider positions */}
      <div className="rounded-xl border border-white/10 bg-white/[0.02] p-3 space-y-2">
        <div className="text-sm font-semibold text-foreground">Liquid positions</div>
        {!connected || !publicKey ? (
          <div className="text-xs muted-text">
            Connect a wallet to read your mSOL and JitoSOL balances.
          </div>
        ) : allPositions.length === 0 || !hasAnyLiquidPosition ? (
          <div className="text-xs muted-text">No liquid deposits recorded for this wallet.</div>
        ) : (
          <div className="space-y-1.5">
            {allPositions.map((row) => {
              const bal = row.position?.tokenBalance ?? 0;
              return (
                <div key={row.id} className="flex items-center justify-between gap-2 text-xs">
                  <span className="text-foreground font-semibold">
                    {row.name} ({row.tokenSymbol})
                  </span>
                  <span className="muted-text text-right">
                    {bal > 0 && row.position
                      ? `${formatNumber(bal, 6)} ${row.tokenSymbol} ≈ ${formatNumber(row.position.solEquivalent, 6)} SOL`
                      : "0"}
                  </span>
                </div>
              );
            })}
          </div>
        )}
        <div className="text-[0.6rem] muted-text italic">
          Balances read from your on-chain token accounts for both providers.
        </div>
      </div>

      <EpochProgressPie label="Epoch progress" />

      <div className="text-[0.65rem] muted-text">
        {provider?.name ?? providerMeta(providerId).name} charges {provider?.rewardFeePct ?? 0}% on rewards and {provider?.withdrawalFeePct ?? 0}% on delayed unstake.
        Growth bars are measured from real daily snapshots only — no projected or simulated earnings. The exchange rate
        is read live. Liquid staking carries additional protocol, smart-contract, liquidity and token-market risks. Not financial advice.
      </div>
      <WalletModal open={walletModalOpen} onClose={() => setWalletModalOpen(false)} />
    </GlassCard>
  );
}
