"use client";

import { useCallback, useEffect, useState } from "react";
import { useWallet } from "@solana/wallet-adapter-react";
import { useWalletConnection } from "@/hooks/useWalletConnection";
import { useToast } from "@/components/ui/toast";
import { CREATOR_WALLET } from "@/lib/constants";
import { shortenAddress, formatNumber } from "@/lib/formatting";
import { GlassCard } from "@/components/ui/GlassCard";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import { CopyButton } from "@/components/ui/CopyButton";
import { SectionHeading } from "@/components/ui/SectionHeading";
import { VaultIcon } from "@/components/ui/icons";
import {
  signSerializedBase64,
  type AnySigner,
} from "@/lib/wallet/solflare-safe";

const EXPLORER_BASE_URL = "https://solscan.io";

interface Credentials {
  address: string;
  nonce: string;
  signature: string;
}

interface Diagnostics {
  addresses: {
    pool: string;
    config: string;
    mint: string;
    baseVault: string;
    quoteVault: string;
    creator: string | null;
    leftoverReceiver: string | null;
    feeClaimer: string | null;
  };
  state: {
    curveComplete: boolean;
    isMigrated: boolean;
    migrationProgress: number;
    hasSwap: boolean;
    isWithdrawLeftover: boolean;
    isCreatorWithdrawSurplus: boolean;
    isPartnerWithdrawSurplus: boolean;
    migrationFeeWithdrawStatus: number;
    migrationThresholdSol: number | null;
    baseReserveMulo: number;
    quoteReserveSol: number;
  };
  fees: {
    protocolMigrationBaseFeeMulo: number;
    protocolMigrationQuoteFeeSol: number;
    totalTradingQuoteFeeSol: number;
  };
  actions: {
    withdrawLeftover: {
      available: boolean;
      signerIsReceiver: boolean;
      withdrawsMulo: number;
    };
    withdrawMigrationFee: {
      available: boolean;
      signerIsCreator: boolean;
    };
  };
  checks: {
    walletIsCreatorAndReceiver: boolean;
  };
}

type ActionId = "withdraw-leftover" | "withdraw-migration-fee";

interface Prepared {
  txBase64: string;
  expiresAt: number;
  action: ActionId;
}

type Phase =
  | { kind: "idle" }
  | { kind: "confirm"; action: ActionId }
  | { kind: "preparing"; action: ActionId }
  | { kind: "signing"; action: ActionId }
  | { kind: "submitting"; action: ActionId }
  | { kind: "done"; action: ActionId; signature: string; explorerUrl: string }
  | { kind: "error"; action: ActionId; message: string };

function StatusBadge({ ok, label }: { ok: boolean; label: string }) {
  return <Badge variant={ok ? "green" : "red"}>{label}</Badge>;
}

export function MuvaRecoverySection({ credentials }: { credentials: Credentials }) {
  const { connected, publicKey, signTransaction } = useWallet();
  const { walletState } = useWalletConnection();
  const { notify } = useToast();

  const [diag, setDiag] = useState<Diagnostics | null>(null);
  const [loading, setLoading] = useState(false);
  const [phase, setPhase] = useState<Phase>({ kind: "idle" });

  const isCreatorConnected = connected && publicKey?.toBase58() === CREATOR_WALLET;

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/muva/recover/diagnose");
      const json = await res.json().catch(() => null);
      if (json?.success) {
        setDiag(json.data as Diagnostics);
      } else {
        notify({
          title: "Diagnostic failed",
          message: json?.error ?? `Request failed (${res.status})`,
          variant: "error",
        });
      }
    } catch {
      notify({ title: "Diagnostic failed", variant: "error", message: "Network error." });
    } finally {
      setLoading(false);
    }
  }, [notify]);

  useEffect(() => {
    fetch("/api/muva/recover/diagnose")
      .then((res) => res.json().catch(() => null) as Promise<{ success: boolean; data?: Diagnostics; error?: string } | null>)
      .then((json) => {
        if (json?.success) {
          setDiag(json.data as Diagnostics);
        } else {
          notify({
            title: "Diagnostic failed",
            message: json?.error ?? "Request failed",
            variant: "error",
          });
        }
      })
      .catch(() => {
        notify({ title: "Diagnostic failed", variant: "error", message: "Network error." });
      });
  }, [notify]);

  async function refresh() {
    setLoading(true);
    await load();
  }

  function start(action: ActionId) {
    setPhase({ kind: "confirm", action });
  }

  function cancel() {
    setPhase({ kind: "idle" });
  }

  async function confirmAndSend() {
    const action = phase.kind === "confirm" ? phase.action : null;
    if (!action) return;
    if (!publicKey || !signTransaction) return;

    setPhase({ kind: "preparing", action });
    try {
      const prep = await fetch("/api/muva/recover/prepare", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...credentials, action }),
      });
      const prepJson = await prep.json().catch(() => null);
      if (!prep.ok || !prepJson?.success) {
        throw new Error(prepJson?.error ?? `Preparation failed (${prep.status})`);
      }
      const prepared = prepJson.data as Prepared;

      setPhase({ kind: "signing", action });
      if (Date.now() > prepared.expiresAt) {
        throw new Error("The prepared transaction expired; try again.");
      }
      const signedBase64 = await signSerializedBase64(
        signTransaction as AnySigner,
        walletState.walletName,
        prepared.txBase64
      );

      setPhase({ kind: "submitting", action });
      const sub = await fetch("/api/muva/swap/submit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          signedTxBase64: signedBase64,
          wallet: publicKey.toBase58(),
        }),
      });
      const subJson = await sub.json().catch(() => null);
      if (!sub.ok || !subJson?.success || !subJson.data?.signature) {
        throw new Error(subJson?.error ?? `Broadcast failed (${sub.status})`);
      }

      const signature = subJson.data.signature as string;
      setPhase({
        kind: "done",
        action,
        signature,
        explorerUrl: `${EXPLORER_BASE_URL}/tx/${signature}`,
      });
      notify({ title: "Transaction confirmed", message: shortenAddress(signature, 10), variant: "success" });
      void load();
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      setPhase({ kind: "error", action, message });
      notify({ title: "Recovery action failed", message, variant: "error" });
    }
  }

  const busy =
    phase.kind === "preparing" || phase.kind === "signing" || phase.kind === "submitting";

  const confirmLabel =
    phase.kind === "confirm" && phase.action === "withdraw-leftover"
      ? `Withdraw ${diag ? formatNumber(diag.actions.withdrawLeftover.withdrawsMulo, 0) : ""} MUVA leftover`
      : phase.kind === "confirm" && phase.action === "withdraw-migration-fee"
        ? "Claim creator migration fee"
        : "";

  return (
    <GlassCard>
      <div className="flex items-center justify-between mb-4">
        <SectionHeading title="MUVA Recovery" icon={<VaultIcon />} />
        <div className="flex items-center gap-2">
          <Badge variant="amber">DBC migrated</Badge>
          <Button variant="ghost" size="sm" onClick={() => void refresh()} disabled={loading}>
            {loading ? "Refreshing..." : "Refresh"}
          </Button>
        </div>
      </div>

      {!isCreatorConnected && (
        <p className="muted-text text-xs mb-4">
          Connect the creator wallet to run recovery actions. Required:{" "}
          {shortenAddress(CREATOR_WALLET)}.
        </p>
      )}

      {diag && (
        <>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-2 mb-4">
            <Field label="Curve" value={diag.state.curveComplete ? "Complete" : "Active"} />
            <Field
              label="Migrated"
              value={diag.state.isMigrated ? "Yes" : "No"}
            />
            <Field
              label="Migration progress"
              value={`${diag.state.migrationProgress}/3`}
            />
            <Field
              label="Swaps"
              value={diag.state.hasSwap ? "Enabled" : "Disabled"}
            />
          </div>

          <div className="grid grid-cols-2 md:grid-cols-4 gap-2 mb-4">
            <Field
              label="Base reserve (MUVA)"
              value={formatNumber(diag.state.baseReserveMulo, 0)}
            />
            <Field
              label="Quote reserve (SOL)"
              value={formatNumber(diag.state.quoteReserveSol, diag.state.quoteReserveSol < 1 ? 6 : 2)}
            />
            <Field
              label="Leftover withdrawn"
              value={diag.state.isWithdrawLeftover ? "Yes" : "No"}
            />
            <Field
              label="Migration fee"
              value={diag.state.migrationFeeWithdrawStatus === 0 ? "Unclaimed" : "Claimed"}
            />
          </div>

          <div className="space-y-1.5 mb-4 text-xs">
            <Row label="Leftover receiver">
              <span className="font-mono text-foreground">{shortenAddress(diag.addresses.leftoverReceiver ?? "—")}</span>
              {diag.addresses.leftoverReceiver && (
                <CopyButton value={diag.addresses.leftoverReceiver} className="!text-muted !p-0" />
              )}
            </Row>
            <Row label="Fee claimer">
              <span className="font-mono text-foreground">{shortenAddress(diag.addresses.feeClaimer ?? "—")}</span>
            </Row>
          </div>

          <div className="grid lg:grid-cols-2 gap-4">
            <div className="space-y-3">
              <div className="p-3 rounded-xl bg-black/30 border border-white/5">
                <div className="flex items-center justify-between mb-2">
                  <p className="text-xs font-bold uppercase tracking-widest muted-text">
                    Withdraw MUVA leftover
                  </p>
                  {diag.actions.withdrawLeftover.available ? (
                    <StatusBadge ok label="Ready" />
                  ) : (
                    <StatusBadge ok={false} label={diag.state.isWithdrawLeftover ? "Done" : "Blocked"} />
                  )}
                </div>
                <p className="muted-text text-xs mb-3 leading-relaxed">
                  Transfers the remaining base reserve (
                  {formatNumber(diag.actions.withdrawLeftover.withdrawsMulo, 0)} MUVA) out
                  of the DBC vault to the leftover receiver.
                </p>
                {!diag.actions.withdrawLeftover.signerIsReceiver && (
                  <p className="text-xs text-amber-300 mb-2">
                    This wallet is not the configured leftover receiver.
                  </p>
                )}
                {busy && phase.action === "withdraw-leftover" ? (
                  <Button variant="gold" size="sm" className="w-full" disabled>
                    {phase.kind === "preparing"
                      ? "Preparing…"
                      : phase.kind === "signing"
                        ? "Waiting for wallet…"
                        : "Broadcasting…"}
                  </Button>
                ) : (
                  <>
                    {phase.kind === "confirm" && phase.action === "withdraw-leftover" ? (
                      <div className="flex gap-2">
                        <Button variant="gold" size="sm" className="flex-1" onClick={() => void confirmAndSend()}>
                          Sign & send
                        </Button>
                        <Button variant="ghost" size="sm" onClick={cancel}>
                          Cancel
                        </Button>
                      </div>
                    ) : (
                      <Button
                        variant="gold"
                        size="sm"
                        className="w-full"
                        disabled={
                          !isCreatorConnected ||
                          !diag.actions.withdrawLeftover.available ||
                          !diag.actions.withdrawLeftover.signerIsReceiver
                        }
                        onClick={() => start("withdraw-leftover")}
                      >
                        Withdraw MUVA leftover
                      </Button>
                    )}
                  </>
                )}
              </div>

              <div className="p-3 rounded-xl bg-black/30 border border-white/5">
                <div className="flex items-center justify-between mb-2">
                  <p className="text-xs font-bold uppercase tracking-widest muted-text">
                    Claim creator migration fee
                  </p>
                  {diag.actions.withdrawMigrationFee.available ? (
                    <StatusBadge ok label="Ready" />
                  ) : (
                    <StatusBadge ok={false} label="Claimed" />
                  )}
                </div>
                <p className="muted-text text-xs mb-3 leading-relaxed">
                  Claims the creator&apos;s slice of the MUVA migration fee (recorded:{" "}
                  {formatNumber(diag.fees.protocolMigrationQuoteFeeSol, 6)} SOL protocol quote fee).
                </p>
                {busy && phase.action === "withdraw-migration-fee" ? (
                  <Button variant="gold" size="sm" className="w-full" disabled>
                    {phase.kind === "preparing"
                      ? "Preparing…"
                      : phase.kind === "signing"
                        ? "Waiting for wallet…"
                        : "Broadcasting…"}
                  </Button>
                ) : (
                  <>
                    {phase.kind === "confirm" && phase.action === "withdraw-migration-fee" ? (
                      <div className="flex gap-2">
                        <Button variant="gold" size="sm" className="flex-1" onClick={() => void confirmAndSend()}>
                          Sign & send
                        </Button>
                        <Button variant="ghost" size="sm" onClick={cancel}>
                          Cancel
                        </Button>
                      </div>
                    ) : (
                      <Button
                        variant="gold"
                        size="sm"
                        className="w-full"
                        disabled={
                          !isCreatorConnected ||
                          !diag.actions.withdrawMigrationFee.available ||
                          !diag.actions.withdrawMigrationFee.signerIsCreator
                        }
                        onClick={() => start("withdraw-migration-fee")}
                      >
                        Claim migration fee
                      </Button>
                    )}
                  </>
                )}
              </div>
            </div>

            <div className="space-y-2 text-xs">
              {confirmLabel && (
                <p className="text-sm text-foreground font-semibold mb-2">{confirmLabel}</p>
              )}
              {phase.kind === "done" && (
                <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30">
                  <p className="text-emerald-300 text-xs font-bold mb-1">
                    Transaction confirmed
                  </p>
                  <a
                    href={phase.explorerUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-xs text-emerald-100 underline break-all"
                  >
                    {phase.signature}
                  </a>
                </div>
              )}
              {phase.kind === "error" && (
                <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/30">
                  <p className="text-red-300 text-xs font-bold mb-1">Failed</p>
                  <p className="text-red-100/80 text-xs break-words">{phase.message}</p>
                </div>
              )}
              <div className="grid grid-cols-2 gap-2">
                <div className="p-2 rounded-lg bg-black/20">
                  <p className="muted-text text-[0.6rem] uppercase tracking-widest">Total trading fees (SOL)</p>
                  <p className="text-xs font-mono text-foreground tabular-nums">
                    {formatNumber(diag.fees.totalTradingQuoteFeeSol, 6)}
                  </p>
                </div>
                <div className="p-2 rounded-lg bg-black/20">
                  <p className="muted-text text-[0.6rem] uppercase tracking-widest">Receiver is creator</p>
                  <p className="text-xs font-mono text-foreground">
                    {diag.checks.walletIsCreatorAndReceiver ? "Yes" : "No"}
                  </p>
                </div>
              </div>
            </div>
          </div>
        </>
      )}

      {!diag && !loading && (
        <p className="muted-text text-xs">Run the refresh button (or check back) to load diagnostics.</p>
      )}
    </GlassCard>
  );
}

function Field({ label, value }: { label: string; value: string }) {
  return (
    <div className="p-2 rounded-lg bg-black/20 border border-white/5">
      <p className="muted-text text-[0.6rem] uppercase tracking-widest mb-0.5">{label}</p>
      <p className="text-sm font-semibold text-foreground tabular-nums truncate">{value}</p>
    </div>
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-2 border-b border-white/5 last:border-0 pb-1.5">
      <span className="muted-text text-[0.65rem] uppercase tracking-widest">{label}</span>
      <span className="flex items-center gap-1.5">{children}</span>
    </div>
  );
}