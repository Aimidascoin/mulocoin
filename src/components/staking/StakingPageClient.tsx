"use client";

import { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from "react";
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
import { GrowthChart } from "@/components/staking/GrowthChart";
import { GrowthReport } from "@/components/staking/GrowthReport";
import { StakingRevenueCard } from "@/components/staking/StakingRevenueCard";
import { WalletModal } from "@/components/wallet/WalletModal";
import { EpochProgressPie } from "@/components/staking/EpochProgressPie";
import { sharedGet } from "@/lib/http/shared-get";
import { trackFunnelEvent } from "@/lib/ops/track-client";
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
import { recommendStaking } from "@/lib/liquid-staking/recommendation";
import type { RecommendationResult, StakingPreference } from "@/lib/liquid-staking/recommendation";
import { buildInceptionGrowth } from "@/lib/staking/inception-growth";
import {
  recordGrowthSnapshot,
  readGrowthSnapshots,
  type GrowthSnapshot,
} from "@/lib/staking/growth-history";
import {
  DEFAULT_MIN_DELEGATION_SOL,
  buildDeactivateTransaction,
  buildWithdrawTransaction,
  STAKE_RENT_RESERVE_SOL,
} from "@/lib/staking/delegation";
import {
  Keypair,
  PublicKey,
  LAMPORTS_PER_SOL,
  StakeProgram,
  Transaction,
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
  // Read ?ref= from the URL store so the page shell can be prerendered once
  // (server snapshot is null; the client snapshot reads the real query).
  const referrer = useSyncExternalStore(
    () => () => undefined,
    () =>
      typeof window === "undefined"
        ? null
        : new URLSearchParams(window.location.search).get("ref"),
    () => null
  );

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
  const [positions, setPositions] = useState<
    {
      pubkey: string;
      lamports: number;
      voter: string | null;
      activationEpoch: number | null;
      deactivationEpoch: number | null;
    }[]
  >([]);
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
  const [currentEpoch, setCurrentEpoch] = useState<number | null>(null);
  const [confirmExitKey, setConfirmExitKey] = useState<string | null>(null);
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
  } = useLiquidDeposits();

  // Real historical SOL rates, so the liquid-staking bars can show the actual
  // % change over each horizon from day one instead of waiting for snapshots.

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
  // A ?ref= link applies to liquid deposits only, so open that panel directly.
  useEffect(() => {
    if (!referrer) return;
    const t = setTimeout(() => setStakingMode("liquid"), 0);
    return () => clearTimeout(t);
  }, [referrer]);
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
      const [accounts, epochInfo] = await Promise.all([
        connection.getParsedProgramAccounts(StakeProgram.programId, {
          filters: [{ memcmp: { offset: 8, bytes: publicKey.toBase58() } }],
        }),
        connection.getEpochInfo().catch(() => null),
      ]);
      setCurrentEpoch(epochInfo?.epoch ?? null);
      const parsed = accounts.map((a) => {
        const info = (a.account.data as { parsed?: { type?: string; info?: { stake?: { delegation?: { voter?: string; activationEpoch?: number | string; deactivationEpoch?: number | string }; stake?: number } } } }).parsed;
        const lamports = a.account.lamports;
        const delegation = info?.info?.stake?.delegation;
        const voter = delegation?.voter ?? null;
        const activationEpoch =
          delegation?.activationEpoch !== undefined && delegation?.activationEpoch !== null
            ? Number(delegation.activationEpoch)
            : null;
        const deactivationEpoch =
          delegation?.deactivationEpoch !== undefined && delegation?.deactivationEpoch !== null
            ? Number(delegation.deactivationEpoch)
            : null;
        return { pubkey: a.pubkey.toBase58(), lamports, voter, activationEpoch, deactivationEpoch };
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
            const r = await sharedGet(
              `/api/liquid-staking/position?wallet=${publicKey.toBase58()}&network=mainnet-beta&provider=${meta.id}`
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

  // Both native and liquid positions refresh every 10 seconds while connected.
  // (Slowed from 3s to stay inside the Vercel free-tier CPU budget.)
  useEffect(() => {
    if (!connected) return;
    const t = setInterval(() => {
      void loadPositions(true);
      void loadLiquidPositions(true);
    }, 10_000);
    return () => clearInterval(t);
  }, [connected, loadPositions, loadLiquidPositions]);

  const liquidSol = walletState?.solBalance ?? 0;
  const insufficient = (connected && totalSol > liquidSol) || belowMinimum;
  // Largest valid delegation leaving room for the rent reserve + tx fees.
  const maxAmountSol =
    Math.max(0, Math.floor((liquidSol - STAKE_RENT_RESERVE_SOL - 0.001) * 1e6) / 1e6);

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
    setStatus("Verifying validator and preparing transaction on Solana mainnet…");
    try {
      // The stake account key is generated here and never leaves the browser.
      // The server only receives its public key, re-verifies eligibility and
      // builds the unsigned transaction — a caller cannot skip that gate.
      const stakeAccount = Keypair.generate();
      const prepareRes = await fetch("/api/staking/delegate/prepare", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          votePubkey: selected.votePubkey,
          wallet: publicKey.toBase58(),
          stakeAccountPubkey: stakeAccount.publicKey.toBase58(),
          amountSol: amountSolNum,
          network: "mainnet-beta",
        }),
      });
      const prepareJson = await prepareRes.json().catch(() => null);
      if (!prepareRes.ok || !prepareJson?.success) {
        throw new Error(
          prepareJson?.error ?? "Validator failed mainnet eligibility verification."
        );
      }
      const prepared = prepareJson.data as {
        transaction?: string;
        votePubkey?: string;
        stakeAccountPubkey?: string;
        eligibility?: { verified?: boolean };
      };
      if (
        typeof prepared?.transaction !== "string" ||
        prepared.votePubkey !== selected.votePubkey ||
        prepared.stakeAccountPubkey !== stakeAccount.publicKey.toBase58() ||
        prepared.eligibility?.verified !== true
      ) {
        throw new Error(
          "The prepared transaction does not match the selected validator and stake account."
        );
      }

      setStatus("Awaiting wallet signature…");
      const bytes = Uint8Array.from(atob(prepared.transaction), (c) =>
        c.charCodeAt(0)
      );
      const tx = Transaction.from(bytes);
      trackFunnelEvent("stake_prepare", "/staking");
      const sig = await sendTransaction(tx, connection, { signers: [stakeAccount] });
      setStatus("Confirming on-chain…");
      const confirmation = await connection.confirmTransaction(sig, "confirmed");
      if (confirmation.value.err) {
        throw new Error(
          `Delegation transaction failed on-chain. Tx: ${sig.slice(0, 8)}…`
        );
      }
      trackFunnelEvent("stake_confirmed", "/staking");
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
    amountSolNum,
    solPrice,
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

  // Withdraw eligibility from on-chain epochs: a stake whose
  // deactivationEpoch is u64::MAX (>=1e15 here) was never deactivated.
  const stakeStatus = (p: {
    activationEpoch: number | null;
    deactivationEpoch: number | null;
  }): { label: string; canDeactivate: boolean; canWithdraw: boolean } => {
    const deact = p.deactivationEpoch;
    const neverDeactivated = deact === null || deact >= 1e15;
    if (neverDeactivated) {
      if (
        currentEpoch !== null &&
        p.activationEpoch !== null &&
        p.activationEpoch > currentEpoch
      ) {
        return {
          label: `Activating — fully active from epoch ${p.activationEpoch}. Withdraw unlocks only after deactivating and waiting for that epoch to pass.`,
          canDeactivate: true,
          canWithdraw: false,
        };
      }
      return {
        label:
          "Active — Deactivate first, then Withdraw after the deactivation epoch passes (1 epoch ≈ 2 days).",
        canDeactivate: true,
        canWithdraw: false,
      };
    }
    if (currentEpoch === null) {
      return {
        label: "Deactivation scheduled — refresh to check withdraw timing.",
        canDeactivate: false,
        canWithdraw: false,
      };
    }
    if (deact <= currentEpoch) {
      return {
        label: "Deactivated — withdrawable now.",
        canDeactivate: false,
        canWithdraw: true,
      };
    }
    const left = deact - currentEpoch;
    return {
      label: `Deactivating — withdrawable from epoch ${deact} (~${left} epoch${left === 1 ? "" : "s"} left, ≈2 days each).`,
      canDeactivate: false,
      canWithdraw: false,
    };
  };

  // Two-step confirm for deactivate/withdraw: first click arms, second executes.
  useEffect(() => {
    if (!confirmExitKey) return;
    const t = setTimeout(() => setConfirmExitKey(null), 6000);
    return () => clearTimeout(t);
  }, [confirmExitKey]);

const handleNativeDeactivate = async (stakePubkey: string) => {
    if (!connected || !publicKey) return;
    setNativeExitLoading(stakePubkey + ":deactivate");
    try {
      const tx = buildDeactivateTransaction({ stakePubkey: new PublicKey(stakePubkey), authorizedPubkey: publicKey });
      tx.feePayer = publicKey;
      const { blockhash } = await connection.getLatestBlockhash("confirmed");
      tx.recentBlockhash = blockhash;
      const sig = await sendTransaction(tx, connection);
      const confirmation = await connection.confirmTransaction(sig, "confirmed");
      if (confirmation.value.err) {
        throw new Error(`Deactivation transaction failed on-chain. Tx: ${sig.slice(0, 8)}…`);
      }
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
      const confirmation = await connection.confirmTransaction(sig, "confirmed");
      if (confirmation.value.err) {
        throw new Error(`Withdraw transaction failed on-chain. Tx: ${sig.slice(0, 8)}…`);
      }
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
    const nativeBasis =
      nativeCostBasis.investedSol > 0
        ? { initialSol: nativeCostBasis.investedSol, date: nativeCostBasis.since ?? 0 }
        : null;

    const liquidGrowth = (id: LiquidProviderId, label: string, balanceSol: number) => {
      const record = resolveLiquidRecord(id, liquidRecords);
      const basis = record ? { initialSol: record.initialSol, date: record.date } : null;
      const growth = buildInceptionGrowth({
        deposits: depositsByProvider[id] ?? [],
        basis,
        snapshots: growthSnaps[`${snapshotWalletKey ?? "anon"}:${id}`] ?? readGrowthSnapshots(`${snapshotWalletKey ?? "anon"}:${id}`),
        currentSol: balanceSol,
      });
      return { id, label, balanceSol, growth };
    };

    const nativeGrowth = buildInceptionGrowth({
      deposits: [],
      basis: nativeBasis,
      snapshots: growthSnaps[`${snapshotWalletKey ?? "anon"}:native`] ?? readGrowthSnapshots(`${snapshotWalletKey ?? "anon"}:native`),
      currentSol: totalStakedSol,
    });

    return [
      { id: "native" as const, label: "SOL stake", balanceSol: totalStakedSol, growth: nativeGrowth },
      liquidGrowth("marinade", "mSOL", marinadeSol),
      liquidGrowth("jito", "JitoSOL", jitoSol),
    ];
  }, [
    snapshotWalletKey,
    growthSnaps,
    totalStakedSol,
    nativeCostBasis,
    marinadeSol,
    jitoSol,
    liquidRecords,
    depositsByProvider,
  ]);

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
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <a
              href="/learn"
              className="inline-flex items-center gap-1.5 rounded-lg border border-gold/40 bg-gold/10 px-3 py-1.5 text-xs font-semibold text-gold-strong transition hover:bg-gold/20"
            >
              Learn how staking works <span aria-hidden="true">→</span>
            </a>
            <a
              href="/proof"
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-white/5 px-3 py-1.5 text-xs font-semibold text-muted transition hover:border-gold/40 hover:text-gold-strong"
            >
              See real on-chain proof <span aria-hidden="true">→</span>
            </a>
          </div>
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

      {/* Growth from the day you deposited — one graph per investment */}
      <GlassCard className="space-y-3" id="staking-growth">
        <div>
          <div className="text-sm font-semibold text-foreground">How much is your staking growing?</div>
          <div className="text-xs muted-text">
            Measured from the day you put the money in, in SOL. One graph per investment that
            updates as your balance changes. No projections — only real numbers.
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-3">
          {growthRows.map((row) => (
            <GrowthChart
              key={row.id}
              label={row.label}
              growth={row.growth}
              emptyLabel={`No ${
                row.id === "native" ? "native stake" : `${row.label} position`
              } yet`}
            />
          ))}
        </div>

        <div className="space-y-3">
          {growthRows.map((row) => (
            <GrowthReport key={row.id} label={row.label} growth={row.growth} />
          ))}
        </div>

        <div className="text-[0.6rem] muted-text italic">
          The line starts at your deposit and moves only with real balance changes. Daily readings are
          stored in this browser, so the graph fills in as time passes — nothing is invented.
        </div>
      </GlassCard>

      {/* Where the disclosed deposit fee goes — live on-chain buyback wallet */}
      <StakingRevenueCard />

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
        <LiquidStakingPanel referrer={referrer} />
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
          <button
            type="button"
            disabled={!connected || maxAmountSol < minDelegationSol}
            onClick={() => setAmountSolInput(String(maxAmountSol))}
            className="px-3 py-1.5 rounded-full text-xs font-semibold border border-white/10 text-foreground/80 hover:border-white/20 transition-colors disabled:opacity-40"
          >
            Max
          </button>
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
          disabled={
            txLoading || (connected && (insufficient || !selected))
          }
          onClick={() => {
            if (!connected) {
              trackFunnelEvent("stake_connect_open", "/staking");
              setWalletModalOpen(true);
              return;
            }
            void handleDelegate();
          }}
        >
          {txLoading ? "Delegating…" : connected ? "Delegate" : "Connect wallet to delegate"}
        </Button>
        {status && <div className="text-xs muted-text break-all">{status}</div>}
        {connected && !selected && !txLoading && (
          <div className="text-xs muted-text">
            Select a validator above to continue.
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
            {positions.map((p) => {
              const st = stakeStatus(p);
              const dKey = p.pubkey + ":deactivate";
              const wKey = p.pubkey + ":withdraw";
              return (
                <div key={p.pubkey} className="rounded-xl border border-white/10 p-3 text-sm">
                  <div className="flex justify-between">
                    <span className="text-foreground">{shortenAddress(p.pubkey)}</span>
                    <span className="text-foreground">{formatSolShort(p.lamports / LAMPORTS_PER_SOL)}</span>
                  </div>
                  <div className="text-xs muted-text mt-1">
                    Validator: {p.voter ? shortenAddress(p.voter) : "—"}
                  </div>
                  <div
                    className={`text-xs mt-1 ${
                      st.canWithdraw ? "text-emerald-400" : "muted-text"
                    }`}
                  >
                    {st.label}
                  </div>
                  {connected && (
                    <div className="flex gap-2 mt-2">
                      <Button
                        size="sm"
                        variant={confirmExitKey === dKey ? "danger" : "ghost"}
                        disabled={nativeExitLoading === dKey || !st.canDeactivate}
                        onClick={() => {
                          if (confirmExitKey === dKey) {
                            setConfirmExitKey(null);
                            void handleNativeDeactivate(p.pubkey);
                          } else {
                            setConfirmExitKey(dKey);
                          }
                        }}
                      >
                        {nativeExitLoading === dKey
                          ? "Deactivating…"
                          : confirmExitKey === dKey
                            ? "Confirm deactivate?"
                            : "Deactivate"}
                      </Button>
                      <Button
                        size="sm"
                        variant={confirmExitKey === wKey ? "danger" : "ghost"}
                        disabled={nativeExitLoading === wKey || !st.canWithdraw}
                        onClick={() => {
                          if (confirmExitKey === wKey) {
                            setConfirmExitKey(null);
                            void handleNativeWithdraw(p.pubkey, p.lamports);
                          } else {
                            setConfirmExitKey(wKey);
                          }
                        }}
                      >
                        {nativeExitLoading === wKey
                          ? "Withdrawing…"
                          : confirmExitKey === wKey
                            ? "Confirm withdraw?"
                            : "Withdraw (full)"}
                      </Button>
                    </div>
                  )}
                </div>
              );
            })}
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