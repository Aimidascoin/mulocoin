"use client";

import { useCallback, useEffect, useState } from "react";
import { useWallet } from "@solana/wallet-adapter-react";
import { useToast } from "@/components/ui/toast";
import { formatNumber, shortenAddress } from "@/lib/formatting";
import { GlassCard } from "@/components/ui/GlassCard";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import { SectionHeading } from "@/components/ui/SectionHeading";
import { trackFunnelEvent } from "@/lib/ops/track-client";
import { WalletModal } from "@/components/wallet/WalletModal";
import { TokenomicsIcon } from "@/components/ui/icons";

interface QuestStatus {
  id: string;
  title: string;
  description: string;
  points: number;
  frequency: "daily" | "once";
  verify: "self" | "hold-mulo" | "buy-tx";
  claimed: boolean;
}

interface RedemptionOpen {
  id: string;
  points: number;
  muloBaseUnits: string;
  status: string;
  ts: number;
}

interface RedemptionData {
  configured: boolean;
  graduated?: boolean;
  curve?: { currentSol: number; targetSol: number; pct: number } | null;
  rateMuloPerPoint?: number;
  balance?: number;
  muloForBalance?: number;
  open?: RedemptionOpen | null;
  treasuryMulo?: number | null;
}

interface BalanceData {
  configured: boolean;
  day?: string;
  balance?: number;
  earnedToday?: number;
  walletCap?: number;
  poolUsed?: number;
  poolCap?: number;
  quests?: QuestStatus[];
  referrer?: string | null;
}

function toBase64(bytes: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < bytes.length; i += 1) binary += String.fromCharCode(bytes[i]);
  return btoa(binary);
}

export function RewardsSection() {
  const { connected, publicKey, signMessage } = useWallet();
  const { notify } = useToast();

  const [data, setData] = useState<BalanceData | null>(null);
  const [redemption, setRedemption] = useState<RedemptionData | null>(null);
  const [loading, setLoading] = useState(false);
  const [claimingId, setClaimingId] = useState<string | null>(null);
  const [redeeming, setRedeeming] = useState(false);
  const [claimError, setClaimError] = useState<string | null>(null);
  const [walletModalOpen, setWalletModalOpen] = useState(false);
  const [proof, setProof] = useState("");
  const [referrer, setReferrer] = useState("");

  const address = connected ? publicKey?.toBase58() ?? null : null;
  const canSign = typeof signMessage === "function";
  const referrerInvalid =
    !data?.referrer &&
    referrer.trim().length > 0 &&
    !/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(referrer.trim());

  const fetchBalance = useCallback(async (wallet: string) => {
    const res = await fetch(`/api/rewards/balance?address=${encodeURIComponent(wallet)}`);
    const json = await res.json().catch(() => null);
    if (json?.success) {
      setData(json.data as BalanceData);
    } else {
      notify({
        title: "Rewards lookup failed",
        message: json?.error ?? `Request failed (${res.status})`,
        variant: "error",
      });
    }
  }, [notify]);

  useEffect(() => {
    // Render is gated on `address` below, so stale data from a previous
    // wallet stays hidden until the refetch below overwrites it.
    if (!address) return;
    fetch(`/api/rewards/balance?address=${encodeURIComponent(address)}`)
      .then((res) => res.json().catch(() => null) as Promise<{ success: boolean; data?: BalanceData; error?: string } | null>)
      .then((json) => {
        if (json?.success) setData(json.data as BalanceData);
        else if (json && !json.success) {
          notify({ title: "Rewards lookup failed", message: json.error ?? "Request failed", variant: "error" });
        }
      })
      .catch(() => {
        notify({ title: "Rewards lookup failed", message: "Network error.", variant: "error" });
      });
    fetch(`/api/rewards/redemption?address=${encodeURIComponent(address)}`)
      .then((res) => res.json().catch(() => null) as Promise<{ success: boolean; data?: RedemptionData } | null>)
      .then((json) => {
        if (json?.success && json.data) setRedemption(json.data);
      })
      .catch(() => undefined);
  }, [address, notify]);

  async function refresh() {
    if (!address) return;
    setLoading(true);
    try {
      await fetchBalance(address);
      const res = await fetch(`/api/rewards/redemption?address=${encodeURIComponent(address)}`);
      const json = await res.json().catch(() => null);
      if (json?.success && json.data) setRedemption(json.data as RedemptionData);
    } finally {
      setLoading(false);
    }
  }

  async function claim(quest: QuestStatus) {
    if (!address) return;
    if (!signMessage) {
      const message =
        "This wallet doesn't support message signing, which claims require. Try Phantom or Solflare.";
      setClaimError(message);
      notify({ title: "Claim failed", message, variant: "error" });
      return;
    }
    setClaimingId(quest.id);
    setClaimError(null);
    try {
      const nonceRes = await fetch("/api/rewards/nonce", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ address }),
      });
      const nonceJson = await nonceRes.json().catch(() => null);
      if (!nonceRes.ok || !nonceJson?.success) {
        throw new Error(nonceJson?.error ?? `Challenge failed (${nonceRes.status})`);
      }
      const signature = toBase64(await signMessage(new TextEncoder().encode(nonceJson.data.message as string)));

      const claimRes = await fetch("/api/rewards/claim", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          address,
          nonce: nonceJson.data.nonce,
          signature,
          questId: quest.id,
          proof: quest.verify === "buy-tx" ? proof.trim() || undefined : undefined,
          referrer: !data?.referrer && referrer.trim() ? referrer.trim() : undefined,
        }),
      });
      const claimJson = await claimRes.json().catch(() => null);
      if (!claimRes.ok || !claimJson?.success) {
        throw new Error(claimJson?.error ?? `Claim failed (${claimRes.status})`);
      }
      trackFunnelEvent("reward_claimed", "/rewards");
      const earned = claimJson.data?.referralAwarded as number | undefined;
      notify({
        title: `+${quest.points} pts — ${quest.title}`,
        message: earned ? `Your referrer earned +${earned} pts.` : "Points added to your balance.",
        variant: "success",
      });
      setProof("");
      await fetchBalance(address);
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      setClaimError(message);
      notify({ title: "Claim failed", message, variant: "error" });
    } finally {
      setClaimingId(null);
    }
  }

  async function requestRedemption() {
    if (!address) return;
    if (!signMessage) {
      const message =
        "This wallet doesn't support message signing, which redemptions require. Try Phantom or Solflare.";
      setClaimError(message);
      notify({ title: "Redemption failed", message, variant: "error" });
      return;
    }
    setRedeeming(true);
    setClaimError(null);
    try {
      const nonceRes = await fetch("/api/rewards/nonce", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ address }),
      });
      const nonceJson = await nonceRes.json().catch(() => null);
      if (!nonceRes.ok || !nonceJson?.success) {
        throw new Error(nonceJson?.error ?? `Challenge failed (${nonceRes.status})`);
      }
      const signature = toBase64(await signMessage(new TextEncoder().encode(nonceJson.data.message as string)));
      const reqRes = await fetch("/api/rewards/redeem/request", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ address, nonce: nonceJson.data.nonce, signature }),
      });
      const reqJson = await reqRes.json().catch(() => null);
      if (!reqRes.ok || !reqJson?.success) {
        throw new Error(reqJson?.error ?? `Redemption failed (${reqRes.status})`);
      }
      notify({
        title: "Redemption pending",
        message: `${reqJson.data.points} pts → ${formatNumber(reqJson.data.mulo, 2)} MULO. The operator pays out from the treasury; watch this card.`,
        variant: "success",
      });
      await refresh();
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      setClaimError(message);
      notify({ title: "Redemption failed", message, variant: "error" });
    } finally {
      setRedeeming(false);
    }
  }

  return (
    <GlassCard>
      <div className="flex items-center justify-between mb-4">
        <SectionHeading title="MULO Rewards" icon={<TokenomicsIcon />} />
        <div className="flex items-center gap-2">
          <Badge variant="gold">Points</Badge>
          {address && (
            <Button variant="ghost" size="sm" onClick={() => void refresh()} disabled={loading}>
              {loading ? "Refreshing..." : "Refresh"}
            </Button>
          )}
        </div>
      </div>

      <p className="muted-text text-xs mb-4 leading-relaxed">
        Points for backing MULO before graduation, paid from the treasury after the curve
        graduates. Points are a ledger record, not a token — not yield, not mining, and
        not withdrawable before then. See the exact quests, caps and payout rules below.
      </p>

      {!address && (
        <div className="flex flex-col items-start gap-3">
          <p className="text-sm text-foreground">Connect a wallet to earn points.</p>
          <Button
            variant="gold"
            size="sm"
            onClick={() => {
              trackFunnelEvent("rewards_connect_open", "/rewards");
              setWalletModalOpen(true);
            }}
          >
            Connect Wallet
          </Button>
        </div>
      )}

      {address && !data && (
        <p className="muted-text text-xs">Loading your rewards…</p>
      )}

      {address && data && !data.configured && (
        <div className="p-4 rounded-xl bg-black/30 border border-white/5">
          <p className="text-sm font-semibold text-foreground mb-1">Opening soon</p>
          <p className="muted-text text-xs leading-relaxed">
            The points ledger is not connected in this deployment, so no points exist yet
            and every claim button stays closed. The quest rules and caps shown below are
            the configured program, not a promise of payment. Nothing here can take your
            funds: claiming only ever asks for a one-time message signature — never a
            transaction.
          </p>
        </div>
      )}

      {address && data?.configured && (
        <>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-2 mb-4">
            <Stat label="Your points" value={formatNumber(data.balance ?? 0, 0)} />
            <Stat
              label="Earned today"
              value={`${formatNumber(data.earnedToday ?? 0, 0)} / ${formatNumber(data.walletCap ?? 0, 0)}`}
            />
            <Stat
              label="Pool left today"
              value={formatNumber((data.poolCap ?? 0) - (data.poolUsed ?? 0), 0)}
            />
            <Stat label="Wallet" value={shortenAddress(address)} mono />
          </div>

          {!canSign && (
            <div className="mb-4 text-xs text-amber-300 bg-amber-500/10 border border-amber-500/30 rounded-lg px-3 py-2">
              This wallet doesn&rsquo;t support message signing, which claims
              require — try Phantom or Solflare.
            </div>
          )}

          {!data.referrer && (
            <div className="mb-4">
              <label className="muted-text text-[0.65rem] uppercase tracking-widest block mb-1" htmlFor="rewards-referrer">
                Referral wallet (optional, first claim only)
              </label>
              <input
                id="rewards-referrer"
                value={referrer}
                onChange={(e) => setReferrer(e.target.value)}
                placeholder="Wallet that invited you"
                spellCheck={false}
                className="w-full bg-black/30 border border-white/10 rounded-lg px-3 py-2 text-xs font-mono text-foreground placeholder:text-muted/60 outline-none focus:border-amber-400/60"
              />
              {referrerInvalid && (
                <p className="mt-1.5 text-xs text-red-400">
                  Enter a valid Solana wallet address, or clear the field to
                  claim without a referral.
                </p>
              )}
            </div>
          )}

          <div className="space-y-3">
            {data.quests?.map((quest) => (
              <div key={quest.id} className="p-3 rounded-xl bg-black/30 border border-white/5">
                <div className="flex items-center justify-between gap-2 mb-1">
                  <p className="text-sm font-semibold text-foreground">{quest.title}</p>
                  <div className="flex items-center gap-2 shrink-0">
                    <Badge variant="gold">+{quest.points}</Badge>
                    {quest.claimed ? (
                      <Badge variant="green">{quest.frequency === "daily" ? "Done today" : "Claimed"}</Badge>
                    ) : (
                      <Badge variant="amber">{quest.frequency === "daily" ? "Daily" : "Once"}</Badge>
                    )}
                  </div>
                </div>
                <p className="muted-text text-xs mb-3 leading-relaxed">{quest.description}</p>
                {quest.verify === "buy-tx" && !quest.claimed && (
                  <div className="mb-3">
                    <label className="muted-text text-[0.65rem] uppercase tracking-widest block mb-1" htmlFor={`proof-${quest.id}`}>
                      Buy transaction signature
                    </label>
                    <input
                      id={`proof-${quest.id}`}
                      value={proof}
                      onChange={(e) => setProof(e.target.value)}
                      placeholder="Paste the confirmed buy tx signature"
                      spellCheck={false}
                      className="w-full bg-black/30 border border-white/10 rounded-lg px-3 py-2 text-xs font-mono text-foreground placeholder:text-muted/60 outline-none focus:border-amber-400/60"
                    />
                    {proof.trim() === "" && (
                      <p className="mt-1.5 text-xs muted-text">
                        Find it in your wallet&rsquo;s transaction history
                        after buying — claiming stays disabled until pasted.
                      </p>
                    )}
                  </div>
                )}
                <Button
                  variant="gold"
                  size="sm"
                  className="w-full"
                  disabled={
                    quest.claimed ||
                    claimingId !== null ||
                    !canSign ||
                    referrerInvalid ||
                    (quest.verify === "buy-tx" && proof.trim() === "")
                  }
                  onClick={() => void claim(quest)}
                >
                  {claimingId === quest.id ? "Waiting for wallet…" : quest.claimed ? "Claimed" : `Claim ${quest.points} pts`}
                </Button>
              </div>
            ))}
          </div>

{redemption?.configured && (
            <div className="mt-4 p-3 rounded-xl bg-black/30 border border-white/5">
              <div className="flex items-center justify-between mb-2">
                <p className="text-xs font-bold uppercase tracking-widest muted-text">
                  Redemption
                </p>
                {redemption.graduated ? (
                  <Badge variant="green">Open</Badge>
                ) : (
                  <Badge variant="amber">Opens at graduation</Badge>
                )}
              </div>
              {!redemption.graduated ? (
                <p className="muted-text text-xs leading-relaxed">
                  {redemption.curve
                    ? `Curve is ${formatNumber(redemption.curve.pct, 2)}% graduated (${formatNumber(redemption.curve.currentSol, 2)} / ${redemption.curve.targetSol} SOL). Points convert at ${redemption.rateMuloPerPoint ?? 1} MULO per point once it fills.`
                    : "Points convert to treasury MULO once the bonding curve graduates."}
                </p>
              ) : redemption.open ? (
                <p className="text-xs text-foreground leading-relaxed">
                  Redemption <span className="font-mono">{redemption.open.id}</span> is
                  pending operator payout ({formatNumber(redemption.open.points, 0)} pts).
                  Points return to you automatically if it is refunded.
                </p>
              ) : (
                <>
                  <p className="muted-text text-xs mb-3 leading-relaxed">
                    {(redemption.balance ?? 0) > 0 ? (
                      <>
                        Redeemable: <span className="text-foreground font-semibold tabular-nums">{formatNumber(redemption.balance ?? 0, 0)} pts</span>
                        {" "}→ <span className="text-gold font-semibold tabular-nums">{formatNumber(redemption.muloForBalance ?? 0, 2)} MULO</span>
                        {" "}at {redemption.rateMuloPerPoint ?? 1} MULO per point. Treasury holds{" "}
                        {redemption.treasuryMulo == null ? "an unreadable balance" : `${formatNumber(redemption.treasuryMulo, 0)} MULO`}.
                      </>
                    ) : (
                      "No points to redeem yet — complete quests above first."
                    )}
                  </p>
                  <Button
                    variant="gold"
                    size="sm"
                    className="w-full"
                    disabled={(redemption.balance ?? 0) <= 0 || redeeming || !canSign}
                    onClick={() => void requestRedemption()}
                  >
                    {redeeming ? "Waiting for wallet…" : "Redeem points for MULO"}
                  </Button>
                </>
              )}
            </div>
          )}

          {claimError && (
            <div className="mt-3 p-3 rounded-xl bg-red-500/10 border border-red-500/30">
              <p className="text-red-100/80 text-xs break-words">{claimError}</p>
            </div>
          )}
        </>
      )}

      <WalletModal open={walletModalOpen} onClose={() => setWalletModalOpen(false)} />
    </GlassCard>
  );
}

function Stat({ label, value, mono }: { label: string; value: string; mono?: boolean }) {
  return (
    <div className="p-2 rounded-lg bg-black/20 border border-white/5">
      <p className="muted-text text-[0.6rem] uppercase tracking-widest mb-0.5">{label}</p>
      <p className={`text-sm font-semibold text-foreground tabular-nums truncate ${mono ? "font-mono" : ""}`}>{value}</p>
    </div>
  );
}
