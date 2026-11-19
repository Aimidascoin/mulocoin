"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useWallet, useConnection } from "@solana/wallet-adapter-react";
import { useWalletConnection } from "@/hooks/useWalletConnection";
import { useLiquidDeposits } from "@/hooks/useLiquidDeposits";
import { usePrices } from "@/context/prices/PriceProvider";
import { useToast } from "@/components/ui/toast";
import { GlassCard } from "@/components/ui/GlassCard";
import { Button } from "@/components/ui/Button";
import {
  ValidatorIntelligencePanel,
  type SelectedValidator,
} from "@/components/intelligence/ValidatorIntelligencePanel";
import { formatNumber, formatSolShort, formatUsd, shortenAddress } from "@/lib/formatting";
import { LiquidStakingPanel } from "@/components/liquid-staking/LiquidStakingPanel";
import { GrowthRow } from "@/components/staking/GrowthRow";
import { WalletModal } from "@/components/wallet/WalletModal";
import { EpochProgressPie } from "@/components/staking/EpochProgressPie";
import {
  saveNativeRecord,
  removeNativeRecord,
  loadNativeRecords,
  loadLiquidRecords,
  migrateLegacyLiquidRecords,
  resolveLiquidRecord,
  restoreLiquidRecordFromChain,
  profitPct,
  daysSince,
} from "@/lib/staking/profit-tracker";
import type {
  LiquidPositionRecord,
  LiquidProviderId,
  NativePositionRecord,
} from "@/lib/staking/profit-tracker";
import { compareLiquidProviders, recommendStaking } from "@/lib/liquid-staking/recommendation";
import type { RecommendationResult, StakingPreference } from "@/lib/liquid-staking/recommendation";
import { netApyPctForProvider } from "@/lib/liquid-staking/earnings";
import { basisLooksStale, exitCostSol } from "@/lib/staking/growth";
import {
  recordGrowthSnapshot,
  readGrowthSnapshots,
  realGrowth,
  type GrowthSnapshot,
} from "@/lib/staking/growth-history";
import {
  DEFAULT_MIN_DELEGATION_SOL,
  buildDelegationTransaction,
  buildDeactivateTransaction,
  buildWithdrawTransaction,
  STAKE_RENT_RESERVE_SOL,
} from "@/lib/staking/delegation";
import {
  PublicKey,
  LAMPORTS_PER_SOL,
  StakeProgram,
} from "@solana/web3.js";

interface Validator {
  votePubkey: string;
  nodePubkey: string;
  activatedStake: number; // lamports
  commission: number; // percent
  lastVote: number;
}

/**
 * Presets are denominated in SOL because the protocol minimum (SIMD-0490,
 * `stake_raise_minimum_delegation_to_1_sol`) is a SOL amount, not a USD one.
 * A USD preset would drift below the minimum as the SOL price moves.
 */
const PRESET_SOL = [1, 2, 5, 10, 25, 50, 100];
const BASE_YIELD = 7.0; // approximate Solana base staking yield %

export function StakingPageClient() {
  const { connected, publicKey, sendTransaction } = useWallet();
  const { connection } = useConnection();
  const { walletState } = useWalletConnection();
  const { prices } = usePrices();
  const { notify } = useToast();

  const [fallbackSol, setFallbackSol] = useState<number>(150);
  useEffect(() => {
    if (prices.solUsd && prices.solUsd > 0) return;
    let cancelled = false;
    fetch("https://api.coingecko.com/api/v3/simple/price?ids=solana&vs_currencies=usd")
      .then((r) => r.json())
      .then((j) => {
        if (cancelled) return;
        const v = j?.solana?.usd;
        if (typeof v === "number" && v > 0) setFallbackSol(v);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [prices.solUsd]);

  const solPrice = (prices.solUsd && prices.solUsd > 0) ? prices.solUsd : fallbackSol;

  const [validators, setValidators] = useState<Validator[]>([]);
  const [validatorsLoading, setValidatorsLoading] = useState(false);
  const [selectedVote, setSelectedVote] = useState<string | null>(null);
  const [amountSolInput, setAmountSolInput] = useState<string>(
    String(DEFAULT_MIN_DELEGATION_SOL)
  );
  const [minDelegationSol, setMinDelegationSol] = useState<number>(
    DEFAULT_MIN_DELEGATION_SOL
  );
  const [txLoading, setTxLoading] = useState(false);
  const [status, setStatus] = useState<string>("");
  const [positions, setPositions] = useState<{ pubkey: string; lamports: number; voter: string | null }[]>([]);
  const [positionsLoading, setPositionsLoading] = useState(false);
  const [liquidPositions, setLiquidPositions] = useState<Array<{
    id: "marinade" | "jito";
    name: string;
    tokenSymbol: string;
    tokenBalance: number;
    solEquivalent: number;
  }>>([]);
  const [liquidPositionLoading, setLiquidPositionLoading] = useState(false);
  const [nativeExitLoading, setNativeExitLoading] = useState<string | null>(null);
  const [nativeRecords, setNativeRecords] = useState<NativePositionRecord[]>([]);
  const [liquidRecords, setLiquidRecords] = useState<
    Partial<Record<LiquidProviderId, LiquidPositionRecord>>
  >({});
  const [liquidRefreshKey, setLiquidRefreshKey] = useState(0);

  // Verified on-chain deposits, shared with the liquid panel. Used to restore a
  // missing cost basis and to show the actual deposit in the growth card.
  const {
    byProvider: depositsByProvider,
    loading: depositsLoading,
    refresh: refreshDeposits,
  } = useLiquidDeposits();

  useEffect(() => {
    const t = setTimeout(() => setNativeRecords(loadNativeRecords()), 0);
    return () => clearTimeout(t);
  }, [positions]);

  // Liquid cost basis is stored per wallet + provider. Migrate old browser
  // records into this wallet once balances load, then read only this wallet's.
  const walletKey = publicKey?.toBase58() ?? null;
  useEffect(() => {
    if (!walletKey) {
      const t = setTimeout(() => setLiquidRecords({}), 0);
      return () => clearTimeout(t);
    }
    // Wait for the on-chain read before deciding a basis is missing, otherwise
    // the card flashes "No local deposit record" before history has loaded.
    if (depositsLoading) return;
    const t = setTimeout(() => {
      const balances = {
        marinade: liquidPositions.find((p) => p.id === "marinade")?.solEquivalent ?? 0,
        jito: liquidPositions.find((p) => p.id === "jito")?.solEquivalent ?? 0,
      };
      migrateLegacyLiquidRecords(walletKey, balances);
      // Rebuild a missing basis from the wallet's own signed deposits. Idempotent,
      // never overwrites a local record, and refuses a mismatched total.
      restoreLiquidRecordFromChain(walletKey, "marinade", depositsByProvider.marinade, balances.marinade);
      restoreLiquidRecordFromChain(walletKey, "jito", depositsByProvider.jito, balances.jito);
      setLiquidRecords(loadLiquidRecords(walletKey));
    }, 0);
    return () => clearTimeout(t);
  }, [walletKey, liquidPositions, liquidRefreshKey, depositsByProvider, depositsLoading]);

  // The deposit/exit happens inside the liquid panel; without this the growth
  // card above it would keep charting the pre-deposit balance.
  useEffect(() => {
    const onLiquidUpdated = () => setLiquidRefreshKey((k) => k + 1);
    window.addEventListener("solminer:liquid-updated", onLiquidUpdated);
    return () => window.removeEventListener("solminer:liquid-updated", onLiquidUpdated);
  }, []);
  const [stakingMode, setStakingMode] = useState<"native" | "liquid">("native");
  const [preferences, setPreferences] = useState<StakingPreference[]>([]);
  const [walletModalOpen, setWalletModalOpen] = useState(false);

  const amountSolNum = Number(amountSolInput) || 0;

  const amountUsdNum = amountSolNum * solPrice;
  const amountLamports = Math.round(amountSolNum * LAMPORTS_PER_SOL);
  const totalLamports = amountLamports + Math.round(STAKE_RENT_RESERVE_SOL * LAMPORTS_PER_SOL);
  const totalSol = totalLamports / LAMPORTS_PER_SOL;
  const minDelegationLamports = Math.round(minDelegationSol * LAMPORTS_PER_SOL);
  const minDelegationUsd = minDelegationSol * (solPrice || 0);
  const belowMinimum = amountLamports < minDelegationLamports;

  const recommendation = useMemo<RecommendationResult>(() => {
    return recommendStaking({
      amountSol: amountSolNum > 0 ? amountSolNum : 1,
      solPriceUsd: solPrice,
      preferences,
      nativeMinSol: 1,
      nativeEstimatedApyPct: 7,
      liquidEstimatedApyPct: 7,
      liquidWithdrawalFeePct: 0.2,
      liquidInstantUnstakeFeePct: 0.3,
      hasExistingLiquidAta: false,
    });
  }, [amountSolNum, solPrice, preferences]);

  const loadValidators = useCallback(async () => {
    setValidatorsLoading(true);
    try {
      const res = await connection.getVoteAccounts();
      const list: Validator[] = (res.current || [])
        .map((v) => ({
          votePubkey: v.votePubkey,
          nodePubkey: v.nodePubkey,
          activatedStake: v.activatedStake,
          commission: v.commission,
          lastVote: v.lastVote,
        }))
        .sort((a, b) => b.activatedStake - a.activatedStake)
        .slice(0, 5);
      // Keep validators surfaced by SOLMINER AI even if they are outside the
      // top-5-by-stake list, so a recommendation never silently disappears.
      setValidators((prev) => {
        const extras = prev.filter(
          (p) => !list.some((l) => l.votePubkey === p.votePubkey)
        );
        return [...list, ...extras];
      });
      if (list.length && !selectedVote) setSelectedVote(list[0].votePubkey);
    } catch (e) {
      notify({ variant: "error", title: "Could not load validators", message: e instanceof Error ? e.message : String(e) });
    } finally {
      setValidatorsLoading(false);
    }
  }, [connection, notify, selectedVote]);

  const loadPositions = useCallback(async (silent = false) => {
    if (!publicKey) return;
    if (!silent) setPositionsLoading(true);
    try {
      const accounts = await connection.getParsedProgramAccounts(StakeProgram.programId, {
        filters: [{ memcmp: { offset: 8, bytes: publicKey.toBase58() } }],
      });
      const parsed = accounts.map((a) => {
        const info = (a.account.data as { parsed?: { type?: string; info?: { stake?: { delegation?: { voter?: string }; stake?: number } } } }).parsed;
        const lamports = a.account.lamports;
        const voter = info?.info?.stake?.delegation?.voter ?? null;
        return { pubkey: a.pubkey.toBase58(), lamports, voter };
      });
      setPositions(parsed);
    } catch {
      // non-fatal
    } finally {
      if (!silent) setPositionsLoading(false);
    }
  }, [connection, publicKey]);

  useEffect(() => {
    const t = setTimeout(() => {
      void loadValidators();
    }, 0);
    return () => clearTimeout(t);
  }, [loadValidators]);

  useEffect(() => {
    const t = setTimeout(() => {
      if (connected) void loadPositions();
      else setPositions([]);
    }, 0);
    return () => clearTimeout(t);
  }, [connected, loadPositions]);

  // Read the live protocol minimum instead of trusting a hardcoded constant.
  // Falls back to DEFAULT_MIN_DELEGATION_SOL, which matches mainnet today.
  useEffect(() => {
    let cancelled = false;
    connection
      .getStakeMinimumDelegation({ commitment: "confirmed" })
      .then(({ value }) => {
        if (cancelled) return;
        const sol = value / LAMPORTS_PER_SOL;
        if (Number.isFinite(sol) && sol > 0) setMinDelegationSol(sol);
      })
      .catch(() => {
        // Keep the fallback; the chain rejects a too-small stake anyway.
      });
    return () => {
      cancelled = true;
    };
  }, [connection]);

  // Fetch liquid positions for BOTH providers for the summary/growth cards.
  const loadLiquidPositions = useCallback(async (silent = false) => {
    if (!connected || !publicKey) {
      setLiquidPositions([]);
      return;
    }
    if (!silent) setLiquidPositionLoading(true);
    const ids = [
      { id: "marinade" as const, name: "Marinade", tokenSymbol: "mSOL" },
      { id: "jito" as const, name: "Jito", tokenSymbol: "JitoSOL" },
    ];
    try {
      const rows = await Promise.all(
        ids.map(async (meta) => {
          try {
            const r = await fetch(
              `/api/liquid-staking/position?wallet=${publicKey.toBase58()}&network=mainnet-beta&provider=${meta.id}`,
              { cache: "no-store" }
            );
            const json = r.ok ? await r.json() : null;
            return {
              ...meta,
              tokenBalance: json?.success ? Number(json.data.tokenBalance) || 0 : 0,
              solEquivalent: json?.success ? Number(json.data.solEquivalent) || 0 : 0,
            };
          } catch {
            return { ...meta, tokenBalance: 0, solEquivalent: 0 };
          }
        })
      );
      setLiquidPositions(rows);
    } catch {
      setLiquidPositions([]);
    } finally {
      if (!silent) setLiquidPositionLoading(false);
    }
  }, [connected, publicKey]);

  useEffect(() => {
    const t = setTimeout(() => void loadLiquidPositions(), 0);
    return () => clearTimeout(t);
  }, [loadLiquidPositions, liquidRefreshKey]);

  // Both native and liquid positions refresh every 3 seconds while connected.
  useEffect(() => {
    if (!connected) return;
    const t = setInterval(() => {
      void loadPositions(true);
      void loadLiquidPositions(true);
    }, 3000);
    return () => clearInterval(t);
  }, [connected, loadPositions, loadLiquidPositions]);

  const liquidSol = walletState?.solBalance ?? 0;
  const insufficient = (connected && totalSol > liquidSol) || belowMinimum;

  const selected = validators.find((v) => v.votePubkey === selectedVote) ?? null;

  const handleDelegate = useCallback(async () => {
    if (!connected || !publicKey || !selected) {
      notify({ variant: "warning", title: "Connect wallet", message: "Connect a wallet and select a validator first." });
      return;
    }
    if (amountLamports < minDelegationLamports) {
      notify({
        variant: "warning",
        title: "Below protocol minimum",
        message: `Solana requires at least ${minDelegationSol} SOL (≈${formatUsd(
          minDelegationUsd
        )}) per stake account.`,
      });
      return;
    }
    if (totalSol > liquidSol) {
      notify({ variant: "error", title: "Insufficient SOL", message: "Not enough liquid SOL for stake + rent reserve + fees." });
      return;
    }
    setTxLoading(true);
    setStatus("Verifying validator on Solana mainnet…");
    try {
      const verifyRes = await fetch("/api/ai/eligibility", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          votePubkey: selected.votePubkey,
          expectedVotePubkey: selected.votePubkey,
        }),
      });
      const verifyJson = await verifyRes.json().catch(() => null);
      const eligibility = verifyJson?.data as
        | { verified?: boolean; reason?: string | null; commission?: number | null }
        | null;
      if (!verifyRes.ok || !verifyJson?.success || !eligibility?.verified) {
        throw new Error(
          eligibility?.reason ??
            verifyJson?.error ??
            "Validator failed independent mainnet eligibility verification."
        );
      }

      setStatus("Building transaction…");
      const rentExempt = await connection.getMinimumBalanceForRentExemption(StakeProgram.space);
      const { transaction: tx, stakeAccount } = buildDelegationTransaction({
        fromPubkey: publicKey,
        votePubkey: new PublicKey(selected.votePubkey),
        amountLamports,
        rentExemptLamports: rentExempt,
      });
      tx.feePayer = publicKey;
      const { blockhash } = await connection.getLatestBlockhash("confirmed");
      tx.recentBlockhash = blockhash;

      setStatus("Awaiting wallet signature…");
      const sig = await sendTransaction(tx, connection, { signers: [stakeAccount] });
      setStatus("Confirming on-chain…");
      await connection.confirmTransaction(sig, "confirmed");
      notify({ variant: "success", title: "Delegated", message: `Stake account created. Tx: ${sig.slice(0, 8)}…` });
      setStatus(`Success. Signature: ${sig}`);
      saveNativeRecord({
        pubkey: stakeAccount.publicKey.toBase58(),
        initialSol: amountSolNum,
        initialUsd: solPrice > 0 ? amountSolNum * solPrice : null,
        date: Date.now(),
      });
      await loadPositions();
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      notify({ variant: "error", title: "Delegation failed", message: msg });
      setStatus(`Failed: ${msg}`);
    } finally {
      setTxLoading(false);
    }
  }, [
    connected,
    publicKey,
    selected,
    amountLamports,
    minDelegationSol,
    minDelegationLamports,
    minDelegationUsd,
    totalSol,
    liquidSol,
    connection,
    sendTransaction,
    notify,
    loadPositions,
  ]);

  const handleNativeDeactivate = async (stakePubkey: string) => {
    if (!connected || !publicKey) return;
    setNativeExitLoading(stakePubkey + ":deactivate");
    try {
      const tx = buildDeactivateTransaction({ stakePubkey: new PublicKey(stakePubkey), authorizedPubkey: publicKey });
      tx.feePayer = publicKey;
      const { blockhash } = await connection.getLatestBlockhash("confirmed");
      tx.recentBlockhash = blockhash;
      const sig = await sendTransaction(tx, connection);
      await connection.confirmTransaction(sig, "confirmed");
      notify({ variant: "success", title: "Deactivated", message: `Stake deactivating. Tx: ${sig.slice(0, 8)}…` });
      await loadPositions();
    } catch (e) {
      notify({ variant: "error", title: "Deactivate failed", message: e instanceof Error ? e.message : String(e) });
    } finally {
      setNativeExitLoading(null);
    }
  };

  const handleNativeWithdraw = async (stakePubkey: string, lamports: number) => {
    if (!connected || !publicKey) return;
    setNativeExitLoading(stakePubkey + ":withdraw");
    try {
      const tx = buildWithdrawTransaction({ stakePubkey: new PublicKey(stakePubkey), authorizedPubkey: publicKey, toPubkey: publicKey, lamports });
      tx.feePayer = publicKey;
      const { blockhash } = await connection.getLatestBlockhash("confirmed");
      tx.recentBlockhash = blockhash;
      const sig = await sendTransaction(tx, connection);
      await connection.confirmTransaction(sig, "confirmed");
      notify({ variant: "success", title: "Withdrawn", message: `SOL returned to wallet. Tx: ${sig.slice(0, 8)}…` });
      removeNativeRecord(stakePubkey);
      await loadPositions();
    } catch (e) {
      notify({ variant: "error", title: "Withdraw failed", message: e instanceof Error ? e.message : String(e) });
    } finally {
      setNativeExitLoading(null);
    }
  };

  const totalStakedSol = useMemo(
    () => positions.reduce((s, p) => s + p.lamports / LAMPORTS_PER_SOL, 0),
    [positions]
  );

  // Growth bars are built from what the user actually holds: the live stake
  // accounts, the live mSOL/JitoSOL balances, and the local cost basis written
  // on each deposit. A zero balance gets an empty state, never a per-1-SOL
  // hypothetical.
  const nativeGrowthApyPct = selected
    ? (BASE_YIELD * (100 - selected.commission)) / 100
    : BASE_YIELD;
  const marinadeSol = liquidPositions.find((p) => p.id === "marinade")?.solEquivalent ?? 0;
  const jitoSol = liquidPositions.find((p) => p.id === "jito")?.solEquivalent ?? 0;

  const nativeCostBasis = useMemo(() => {
    const records = positions
      .map((p) => nativeRecords.find((r) => r.pubkey === p.pubkey))
      .filter((r): r is NativePositionRecord => Boolean(r));
    return {
      investedSol: records.reduce((sum, r) => sum + r.initialSol, 0),
      since: records.length ? Math.min(...records.map((r) => r.date)) : null,
    };
  }, [positions, nativeRecords]);

  const snapshotWalletKey = walletKey;

  // Record one REAL balance snapshot per calendar day per wallet/pathway. These
  // snapshots are the only source for the growth bars — no APY forecast is drawn.
  const [growthSnaps, setGrowthSnaps] = useState<Record<string, GrowthSnapshot[]>>({});
  useEffect(() => {
    if (!snapshotWalletKey) return;
    const paths: Array<[string, number]> = [
      ["native", totalStakedSol],
      ["marinade", marinadeSol],
      ["jito", jitoSol],
    ];
    const next: Record<string, GrowthSnapshot[]> = {};
    let added = false;
    for (const [id, sol] of paths) {
      const key = `${snapshotWalletKey}:${id}`;
      const before = readGrowthSnapshots(key).length;
      const after = recordGrowthSnapshot(key, sol);
      next[key] = after;
      if (after.length !== before) added = true;
    }
    if (added) {
      const t = setTimeout(() => setGrowthSnaps(next), 0);
      return () => clearTimeout(t);
    }
  }, [snapshotWalletKey, totalStakedSol, marinadeSol, jitoSol]);

  const growthRows = useMemo(() => {
    const fees = new Map(compareLiquidProviders().map((p) => [p.id, p]));
    const balances = { marinade: marinadeSol, jito: jitoSol };

    const realPoints = (id: string, balanceSol: number) => {
      const key = `${snapshotWalletKey ?? "anon"}:${id}`;
      return realGrowth({
        key,
        currentSol: balanceSol,
        snapshots: growthSnaps[key] ?? readGrowthSnapshots(key),
      });
    };

    const liquidRow = (id: LiquidProviderId, label: string, note: string) => {
      const balanceSol = balances[id];
      const apyPct = netApyPctForProvider(id);
      const record = resolveLiquidRecord(id, liquidRecords);
      const exitFeePct = fees.get(id)?.delayedWithdrawalFeePct ?? 0;
      const exitFeeSol = exitCostSol(balanceSol, exitFeePct);
      const investedSol = record?.initialSol ?? null;
      return {
        id,
        label,
        note,
        apyPct,
        balanceSol,
        investedSol,
        sinceDate: record?.date ?? null,
        realGainSol: investedSol !== null ? balanceSol - investedSol : null,
        basisLooksStale: investedSol !== null && basisLooksStale(investedSol, balanceSol),
        exitFeePct,
        exitFeeSol,
        points: realPoints(id, balanceSol),
        deposits: depositsByProvider[id],
        depositsLoading,
      };
    };

    const nativeInvested = nativeCostBasis.investedSol > 0 ? nativeCostBasis.investedSol : null;
    return [
      {
        id: "native" as const,
        label: "Native",
        note: selected ? `commission ${selected.commission}%` : "base-yield estimate",
        apyPct: nativeGrowthApyPct,
        balanceSol: totalStakedSol,
        investedSol: nativeInvested,
        sinceDate: nativeCostBasis.since,
        realGainSol: nativeInvested !== null ? totalStakedSol - nativeInvested : null,
        basisLooksStale: nativeInvested !== null && basisLooksStale(nativeInvested, totalStakedSol),
        exitFeePct: 0,
        exitFeeSol: null,
        points: realPoints("native", totalStakedSol),
        deposits: [],
        depositsLoading: false,
      },
      liquidRow("marinade", "Marinade (mSOL)", "0% reward fee"),
      liquidRow("jito", "Jito (JitoSOL)", "4% reward fee"),
    ];
  }, [
    snapshotWalletKey,
    growthSnaps,
    nativeGrowthApyPct,
    selected,
    totalStakedSol,
    nativeCostBasis,
    marinadeSol,
    jitoSol,
    liquidRecords,
    depositsByProvider,
    depositsLoading,
  ]);

  // Portfolio totals use only measured values: live balances and the real gain
  // against saved deposit records. No yearly forecast is shown.
  const growthSummary = useMemo(() => {
    const funded = growthRows.filter((r) => r.balanceSol > 0);
    const gains = funded
      .map((r) => r.realGainSol)
      .filter((g): g is number => g !== null);
    return {
      totalSol: funded.reduce((s, r) => s + r.balanceSol, 0),
      realGainSol: gains.length ? gains.reduce((s, g) => s + g, 0) : null,
      anyStaleBasis: funded.some((r) => r.basisLooksStale),
    };
  }, [growthRows]);

  const handleUseValidator = useCallback((validator: SelectedValidator) => {
    setValidators((prev) => {
      if (prev.some((v) => v.votePubkey === validator.votePubkey)) return prev;
      return [
        ...prev,
        {
          votePubkey: validator.votePubkey,
          nodePubkey: validator.nodePubkey,
          activatedStake: validator.activatedStakeLamports,
          commission: validator.commission,
          lastVote: 0,
        },
      ];
    });
    setSelectedVote(validator.votePubkey);
    requestAnimationFrame(() => {
      document
        .getElementById("delegation-amount")
        ?.scrollIntoView({ behavior: "smooth", block: "center" });
    });
  }, []);

  return (
    <div className="space-y-6">
      <div className="flex items-start justify-between gap-3 flex-wrap">
        <div>
          <h1 className="text-2xl font-bold text-foreground">Solana Staking</h1>
          <p className="text-sm muted-text mt-1">
            Delegate SOL to a top validator. Non-custodial — your wallet signs every transaction.
          </p>
        </div>
        {connected && publicKey ? (
          <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/40 bg-emerald-500/10 px-3 py-1 text-xs font-semibold uppercase tracking-wider text-emerald-400">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 pulse-dot" aria-hidden />
            Connected · {shortenAddress(publicKey.toBase58())}
          </span>
        ) : (
          <button
            type="button"
            onClick={() => setWalletModalOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-full border border-gold/40 bg-gold/10 px-3 py-1 text-xs font-semibold uppercase tracking-wider text-gold transition hover:bg-gold/20"
          >
            <span className="h-1.5 w-1.5 rounded-full bg-gold" aria-hidden />
            Connect Wallet
          </button>
        )}
      </div>

      {/* Staking recommendation engine */}
      <GlassCard className="space-y-3" id="staking-recommendation">
        <div className="text-sm font-semibold text-foreground">Staking recommendation</div>
        <div className="text-xs muted-text">
          Tell us your priorities and we&rsquo;ll compare native vs liquid staking. You always make the final choice.
        </div>
        <div className="flex flex-wrap gap-2">
          {[
            { id: "choose_validator", label: "Choose my validator" },
            { id: "small_amount", label: "Start small" },
            { id: "liquidity", label: "Want liquidity" },
            { id: "simple", label: "Keep it simple" },
            { id: "low_protocol_risk", label: "Low protocol risk" },
            { id: "compare_returns", label: "Compare returns" },
          ].map((p) => {
            const active = preferences.includes(p.id as StakingPreference);
            return (
              <button
                key={p.id}
                type="button"
                onClick={() =>
                  setPreferences((prev) =>
                    active ? prev.filter((x) => x !== p.id) : [...prev, p.id as StakingPreference]
                  )
                }
                className={`px-3 py-1.5 rounded-full text-xs font-semibold border transition-colors ${
                  active ? "border-gold text-gold bg-gold/10" : "border-white/10 text-foreground/80 hover:border-white/20"
                }`}
              >
                {p.label}
              </button>
            );
          })}
        </div>
        <div className="rounded-xl border border-gold/30 bg-gold/5 p-3 space-y-2">
          <div className="text-sm font-bold text-foreground">{recommendation.headline}</div>
          <div className="text-xs text-foreground/80">
            Recommended: <span className="font-semibold text-gold">{recommendation.recommended === "native" ? "Native Validator Staking" : `Liquid Staking (${recommendation.liquidProviders[0]?.tokenSymbol ?? "mSOL"})`}</span>
            {" · "}<span className="uppercase tracking-wider">{recommendation.confidence} confidence</span>
          </div>
          <ul className="text-xs muted-text list-disc list-inside space-y-0.5">
            {recommendation.reasons.map((r, i) => (
              <li key={i}>{r}</li>
            ))}
          </ul>
          <div className="grid grid-cols-2 gap-2 text-[0.65rem]">
            <div className="rounded-lg border border-white/10 p-2">
              <div className="font-semibold text-foreground">Native</div>
              <div className="muted-text">Viable: {recommendation.native.viable ? "yes" : "no"} · min {recommendation.native.minSol} SOL · ~{recommendation.native.estimatedApyPct}% APY · risk: {recommendation.native.protocolRisk}</div>
            </div>
            <div className="rounded-lg border border-white/10 p-2">
              <div className="font-semibold text-foreground">Liquid ({recommendation.liquidProviders[0]?.tokenSymbol ?? "mSOL"})</div>
              <div className="muted-text">Viable: yes · min {recommendation.liquid.minSol} SOL · ~{recommendation.liquid.estimatedApyPct}% APY · risk: {recommendation.liquid.protocolRisk}</div>
            </div>
          </div>
          <div className="text-[0.6rem] muted-text italic">{recommendation.disclaimer}</div>
        </div>

        {recommendation.liquidProviders?.length > 0 && (
          <div className="mt-3 rounded-xl border border-white/10 p-3 space-y-2">
            <div className="text-xs font-semibold text-foreground">Liquid provider comparison (after fees)</div>
            <div className="space-y-1.5">
              {recommendation.liquidProviders.map((p, i) => (
                <div key={p.id} className="flex items-center justify-between gap-2 text-xs">
                  <span className="text-foreground font-semibold">
                    {i === 0 ? "★ " : ""}{p.name} ({p.tokenSymbol})
                  </span>
                  <span className="muted-text">
                    reward fee {p.rewardFeePct}% · net ~{p.netApyPct}% · liquidity {p.liquidity}
                  </span>
                </div>
              ))}
            </div>
            <div className="text-[0.6rem] muted-text italic">
              JitoSOL adds MEV/priority-fee yield; mSOL has 0% reward fee. Net figures are estimates.
            </div>
          </div>
        )}
      </GlassCard>

      {/* Profit growth bars: native vs mSOL vs JitoSOL */}
      <GlassCard className="space-y-3" id="staking-growth">
        <div className="flex items-start justify-between gap-2 flex-wrap">
          <div>
            <div className="text-sm font-semibold text-foreground">Real growth by horizon</div>
            <div className="text-xs muted-text">
              Measured changes from daily snapshots stored in this browser — never a projection.
              A horizon stays locked (&ldquo;need Nd&rdquo;) until that much real history exists.
            </div>
          </div>
          <div className="flex items-center gap-3 text-[0.6rem] muted-text">
            <span className="flex items-center gap-1">
              <span className="h-2 w-2 rounded-sm bg-emerald-400" aria-hidden /> growth
            </span>
            <span className="flex items-center gap-1">
              <span className="h-2 w-2 rounded-sm bg-rose-400" aria-hidden /> decline
            </span>
          </div>
        </div>

        {growthSummary.totalSol > 0 && (
          <div className="grid grid-cols-3 gap-2 rounded-xl border border-white/10 bg-white/[0.02] px-2 py-2 text-center">
            <div>
              <div className="text-[0.55rem] muted-text">Position value</div>
              <div className="text-sm font-semibold text-foreground tabular-nums">
                {formatSolShort(growthSummary.totalSol)}
              </div>
            </div>
            <div>
              <div className="text-[0.55rem] muted-text">Real gain on deposits</div>
              <div
                className={`text-sm font-semibold tabular-nums ${
                  (growthSummary.realGainSol ?? 0) >= 0 ? "text-emerald-300" : "text-rose-300"
                }`}
              >
                {growthSummary.realGainSol === null
                  ? "no deposit record"
                  : `${growthSummary.realGainSol >= 0 ? "+" : ""}${formatSolShort(
                      growthSummary.realGainSol
                    )}`}
              </div>
            </div>
            <div>
              <div className="text-[0.55rem] muted-text">Deposit basis</div>
              <div
                className={`text-sm font-semibold tabular-nums ${
                  growthSummary.anyStaleBasis ? "text-amber-300" : "text-foreground"
                }`}
              >
                {growthSummary.anyStaleBasis ? "check — looks stale" : "looks consistent"}
              </div>
            </div>
          </div>
        )}

        <div className="grid gap-3 sm:grid-cols-3">
          {growthRows.map((row) => (
            <GrowthRow
              key={row.id}
              label={row.label}
              note={row.note}
              apyPct={row.apyPct}
              balanceSol={row.balanceSol}
              investedSol={row.investedSol}
              sinceDays={row.sinceDate !== null ? daysSince(row.sinceDate) : null}
              realGainSol={row.realGainSol}
              basisLooksStale={row.basisLooksStale}
              exitFeePct={row.exitFeePct}
              exitFeeSol={row.exitFeeSol}
              points={row.points}
              deposits={row.deposits}
              depositsLoading={row.depositsLoading}
              emptyLabel={`No ${
                row.id === "native" ? "native stake" : `${row.label.split(" ")[0]} position`
              } yet`}
            />
          ))}
        </div>

        <div className="flex justify-end">
          <button
            type="button"
            onClick={refreshDeposits}
            className="text-[0.6rem] font-semibold uppercase tracking-widest text-gold-strong hover:text-foreground"
          >
            Refresh on-chain deposits
          </button>
        </div>

        <div className="text-[0.6rem] muted-text italic">
          Bars are measured from one real balance snapshot per day kept in this browser (per wallet and pathway).
          Nothing is projected: a bar stays locked until the whole day / week / month / year has actually elapsed and
          a snapshot exists for it. Green is a real increase, red a real decrease. The APY shown is the current rate,
          not a gain. &ldquo;Covered by real gain&rdquo; means the measured gain already exceeds the exit fee, not that
          exiting is free. A stale deposit basis is flagged where the saved amount is far from the live balance —
          usually a partial withdrawal, not a market loss. Token-account rent is refundable when the account is closed.
        </div>
      </GlassCard>

      {/* Combined staking positions summary (Stage 7) */}
      {connected && publicKey && (
        <GlassCard className="space-y-2" id="staking-positions-summary">
          <div className="text-sm font-semibold text-foreground">Your staking positions</div>
          <div className="grid grid-cols-2 gap-3 text-sm">
            <div>
              <div className="text-xs muted-text">Native staked</div>
              <div className="font-semibold text-foreground">{formatSolShort(totalStakedSol)}</div>
              <div className="text-[0.65rem] muted-text">{positions.length} stake account{positions.length === 1 ? "" : "s"}</div>
            </div>
            <div>
              <div className="text-xs muted-text">Liquid</div>
              {liquidPositionLoading ? (
                <div className="font-semibold text-foreground">Loading…</div>
              ) : liquidPositions.length > 0 ? (
                <div className="space-y-0.5">
                  {liquidPositions.map((p) => (
                    <div key={p.id} className="text-[0.7rem] text-foreground">
                      <span className="font-semibold">{formatNumber(p.tokenBalance, 6)} {p.tokenSymbol}</span>
                      <span className="muted-text"> ≈ {formatNumber(p.solEquivalent, 6)} SOL</span>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="font-semibold text-foreground">0 mSOL / 0 JitoSOL</div>
              )}
              <div className="text-[0.65rem] muted-text">
                {liquidPositions.some((p) => p.tokenBalance > 0) ? "Live on-chain balance" : "No position yet"}
              </div>
            </div>
          </div>
        </GlassCard>
      )}

      {/* Pathway selector */}
      <div className="flex gap-2 rounded-2xl border border-white/10 bg-white/[0.02] p-1">
        <button
          type="button"
          onClick={() => setStakingMode("native")}
          className={`flex-1 rounded-xl px-4 py-2.5 text-sm font-semibold transition-colors ${
            stakingMode === "native"
              ? "bg-gold/15 text-gold border border-gold/40"
              : "text-foreground/70 hover:text-foreground"
          }`}
        >
          Native Validator Staking
        </button>
        <button
          type="button"
          onClick={() => setStakingMode("liquid")}
          className={`flex-1 rounded-xl px-4 py-2.5 text-sm font-semibold transition-colors ${
            stakingMode === "liquid"
              ? "bg-gold/15 text-gold border border-gold/40"
              : "text-foreground/70 hover:text-foreground"
          }`}
        >
          Liquid Staking (mSOL / JitoSOL)
        </button>
      </div>

      {stakingMode === "liquid" ? (
        <LiquidStakingPanel />
      ) : (
        <>

      {/* Wallet + balance */}
      <GlassCard className="space-y-3">
        <div className="flex items-center justify-between flex-wrap gap-2">
          <div>
            <div className="text-xs muted-text">Wallet</div>
            <div className="text-sm font-semibold text-foreground">
              {connected && publicKey ? shortenAddress(publicKey.toBase58()) : "Not connected"}
            </div>
          </div>
          <div className="text-right">
            <div className="text-xs muted-text">Liquid SOL</div>
            <div className="text-sm font-semibold text-foreground">
              {connected ? `${formatSolShort(liquidSol)} (${formatUsd(liquidSol * (solPrice || 0))})` : "--"}
            </div>
          </div>
        </div>
        <div className="grid grid-cols-2 gap-3 text-sm">
          <div>
            <div className="text-xs muted-text">Staked SOL</div>
            <div className="font-semibold text-foreground">{formatSolShort(totalStakedSol)}</div>
          </div>
          <div>
            <div className="text-xs muted-text">SOL price</div>
            <div className="font-semibold text-foreground">{solPrice ? formatUsd(solPrice) : "--"}</div>
          </div>
        </div>
      </GlassCard>

      {/* Amount */}
      <GlassCard className="space-y-3" id="delegation-amount">
        <div className="text-sm font-semibold text-foreground">Delegation amount</div>
        <div className="flex items-center gap-2">
          <span className="text-xs muted-text">SOL</span>
          <input
            type="number"
            min={minDelegationSol}
            step="0.1"
            value={amountSolInput}
            onChange={(e) => setAmountSolInput(e.target.value)}
            className="flex-1 rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2 text-sm text-foreground"
          />
        </div>
        <div className="flex flex-wrap gap-2">
          {PRESET_SOL.map((p) => (
            <button
              key={p}
              type="button"
              onClick={() => setAmountSolInput(String(Math.max(p, minDelegationSol)))}
              className={`px-3 py-1.5 rounded-full text-xs font-semibold border transition-colors ${
                Number(amountSolInput) === p
                  ? "border-gold text-gold bg-gold/10"
                  : "border-white/10 text-foreground/80 hover:border-white/20"
              }`}
            >
              {p} SOL
            </button>
          ))}
        </div>
        <div className="text-xs muted-text">
          ≈ {formatNumber(amountSolNum, 6)} SOL ({formatUsd(amountUsdNum)})
          {amountSolNum > 0 && (
            <> · total incl. rent reserve: {formatNumber(totalSol, 6)} SOL</>
          )}
        </div>
        <div className="text-xs muted-text">
          Protocol minimum: {formatNumber(minDelegationSol, 3)} SOL
          {solPrice > 0 ? ` (≈${formatUsd(minDelegationUsd)})` : ""}. Available
          liquid: {formatSolShort(liquidSol)}. Wallet must also cover ~
          {STAKE_RENT_RESERVE_SOL} SOL rent reserve + network fees.
        </div>
        {belowMinimum && (
          <div className="text-xs text-red-400">
            Below the {formatNumber(minDelegationSol, 3)} SOL protocol minimum — Solana will reject this stake.
          </div>
        )}
        {connected && !belowMinimum && totalSol > liquidSol && (
          <div className="text-xs text-red-400">Insufficient liquid SOL.</div>
        )}
      </GlassCard>

      {/* SOLMINER AI validator intelligence */}
      <ValidatorIntelligencePanel onUseValidator={handleUseValidator} />

      {/* Native profit tracker + epoch progress */}
      {connected && positions.length > 0 && (
        <GlassCard className="space-y-3">
          <div className="text-sm font-semibold text-foreground">Native profit tracker</div>
          <EpochProgressPie label="Epoch progress" />
          <div className="space-y-2">
            {positions.map((p) => {
              const rec = nativeRecords.find((r) => r.pubkey === p.pubkey);
              const currentSol = p.lamports / LAMPORTS_PER_SOL;
              const gain = rec ? currentSol - rec.initialSol : null;
              const pct = rec ? profitPct(rec.initialSol, currentSol) : null;
              return (
                <div key={p.pubkey} className="rounded-xl border border-white/10 p-3 text-xs space-y-1">
                  <div className="flex justify-between">
                    <span className="text-foreground font-semibold">{shortenAddress(p.pubkey)}</span>
                    <span className="text-foreground">{formatSolShort(currentSol)}</span>
                  </div>
                  {rec ? (
                    <>
                      <div className="flex justify-between"><span className="muted-text">Initial</span><span className="text-foreground">{formatNumber(rec.initialSol, 6)} SOL{rec.initialUsd ? ` (${formatUsd(rec.initialUsd)})` : ""}</span></div>
                      <div className="flex justify-between"><span className="muted-text">Gain</span><span className="text-foreground">{gain !== null ? `${formatNumber(gain, 6)} SOL (${pct?.toFixed(2) ?? "—"}%)` : "—"}</span></div>
                      <div className="flex justify-between"><span className="muted-text">Days staked</span><span className="text-foreground">{daysSince(rec.date).toFixed(1)}</span></div>
                    </>
                  ) : (
                    <div className="muted-text">No local record (delegated before tracking).</div>
                  )}
                </div>
              );
            })}
          </div>
          <div className="text-[0.6rem] muted-text italic">Estimates based on local records + on-chain balances. Not an accounting statement.</div>
        </GlassCard>
      )}

      {/* Epoch progress (native) */}
      <GlassCard className="space-y-2">
        <EpochProgressPie label="Epoch progress (native staking)" />
      </GlassCard>

      {/* Validators */}
      <GlassCard className="space-y-3">
        <div className="flex items-center justify-between">
          <div className="text-sm font-semibold text-foreground">Top 5 validators (by stake)</div>
          <Button size="sm" variant="ghost" onClick={loadValidators} disabled={validatorsLoading}>
            {validatorsLoading ? "Loading…" : "Refresh"}
          </Button>
        </div>
        {validatorsLoading && validators.length === 0 && (
          <div className="text-sm muted-text">Loading validators…</div>
        )}
        <div className="space-y-2">
          {validators.map((v, idx) => {
            const apy = Math.max(0, (BASE_YIELD * (100 - v.commission)) / 100);
            const isSelected = selectedVote === v.votePubkey;
            return (
              <div
                key={v.votePubkey}
                className={`rounded-xl border p-3 transition-colors ${
                  isSelected ? "border-gold bg-gold/5" : "border-white/10 bg-white/[0.02]"
                }`}
              >
                <div className="flex items-center justify-between flex-wrap gap-2">
                  <div>
                    <div className="text-sm font-semibold text-foreground">
                      #{idx + 1} {shortenAddress(v.votePubkey)}
                    </div>
                    <div className="text-xs muted-text">
                      Commission {v.commission}% · Stake {formatNumber(v.activatedStake / LAMPORTS_PER_SOL, 0)} SOL
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="text-sm font-semibold text-foreground">~{formatNumber(apy, 2)}% APY</div>
                    <div className="text-xs muted-text">est. net of commission</div>
                  </div>
                </div>
                <div className="mt-2 flex gap-2">
                  <Button
                    size="sm"
                    variant={isSelected ? "gold" : "ghost"}
                    onClick={() => setSelectedVote(v.votePubkey)}
                  >
                    {isSelected ? "Selected" : "Select"}
                  </Button>
                </div>
              </div>
            );
          })}
        </div>
      </GlassCard>

      {/* Delegate */}
      <GlassCard className="space-y-3">
        <Button
          variant="gold"
          size="lg"
          className="w-full"
          disabled={!connected || txLoading || insufficient || !selected}
          onClick={handleDelegate}
        >
          {txLoading ? "Delegating…" : connected ? "Delegate" : "Connect wallet to delegate"}
        </Button>
        {status && <div className="text-xs muted-text break-all">{status}</div>}
        {!connected && (
          <div className="text-xs muted-text">
            Connect a wallet (Phantom/Solflare) using the button in the header.
          </div>
        )}
      </GlassCard>

      {/* Positions */}
      <GlassCard className="space-y-3">
        <div className="flex items-center justify-between">
          <div className="text-sm font-semibold text-foreground">Your positions</div>
          <Button size="sm" variant="ghost" onClick={() => void loadPositions()} disabled={positionsLoading || !connected}>
            {positionsLoading ? "Loading…" : "Refresh"}
          </Button>
        </div>
        {positions.length === 0 ? (
          <div className="text-sm muted-text">No active stake accounts yet.</div>
        ) : (
          <div className="space-y-2">
            {positions.map((p) => (
              <div key={p.pubkey} className="rounded-xl border border-white/10 p-3 text-sm">
                <div className="flex justify-between">
                  <span className="text-foreground">{shortenAddress(p.pubkey)}</span>
                  <span className="text-foreground">{formatSolShort(p.lamports / LAMPORTS_PER_SOL)}</span>
                </div>
                <div className="text-xs muted-text mt-1">
                  Validator: {p.voter ? shortenAddress(p.voter) : "—"}
                </div>
                {connected && (
                  <div className="flex gap-2 mt-2">
                    <Button size="sm" variant="ghost" disabled={nativeExitLoading === p.pubkey + ":deactivate"} onClick={() => void handleNativeDeactivate(p.pubkey)}>
                      {nativeExitLoading === p.pubkey + ":deactivate" ? "Deactivating…" : "Deactivate"}
                    </Button>
                    <Button size="sm" variant="ghost" disabled={nativeExitLoading === p.pubkey + ":withdraw"} onClick={() => void handleNativeWithdraw(p.pubkey, p.lamports)}>
                      {nativeExitLoading === p.pubkey + ":withdraw" ? "Withdrawing…" : "Withdraw (full)"}
                    </Button>
                  </div>
                )}
              </div>
            ))}
            <div className="text-xs muted-text">
              Total staked: {formatSolShort(totalStakedSol)}.
            </div>
          </div>
        )}
      </GlassCard>
    </>
  )}
    <WalletModal open={walletModalOpen} onClose={() => setWalletModalOpen(false)} />
    </div>
  );
}