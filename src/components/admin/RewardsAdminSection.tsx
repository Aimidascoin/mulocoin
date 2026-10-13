"use client";

import { useEffect, useState } from "react";
import { useWallet } from "@solana/wallet-adapter-react";
import { useToast } from "@/components/ui/toast";
import { MULOCOIN } from "@/lib/mulocoin";
import { shortenAddress, formatNumber } from "@/lib/formatting";
import { GlassCard } from "@/components/ui/GlassCard";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import { CopyButton } from "@/components/ui/CopyButton";
import { SectionHeading } from "@/components/ui/SectionHeading";
import { TokenomicsIcon } from "@/components/ui/icons";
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

interface Redemption {
  id: string;
  wallet: string;
  points: number;
  muloBaseUnits: string;
  status: "pending" | "paid" | "cancelled";
  ts: number;
  paidSig?: string;
}

type Phase =
  | { kind: "idle" }
  | { kind: "working"; id: string; label: string }
  | { kind: "confirm-refund"; id: string };

function muloUi(baseUnits: string): string {
  return formatNumber(Number(baseUnits) / 10 ** MULOCOIN.decimals, 2);
}

export function RewardsAdminSection({ credentials }: { credentials: Credentials }) {
  const { connected, publicKey, signTransaction } = useWallet();
  const { notify } = useToast();

  const [rows, setRows] = useState<Redemption[]>([]);
  const [counts, setCounts] = useState({ pending: 0, paid: 0, cancelled: 0 });
  const [loading, setLoading] = useState(false);
  const [phase, setPhase] = useState<Phase>({ kind: "idle" });
  const [lastSig, setLastSig] = useState<string | null>(null);

  async function load() {
    const res = await fetch("/api/rewards/redeem/pending", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(credentials),
    });
    const json = await res.json().catch(() => null);
    if (json?.success) {
      setRows(json.data.redemptions as Redemption[]);
      setCounts(json.data.counts as { pending: number; paid: number; cancelled: number });
    } else {
      notify({
        title: "Redemptions lookup failed",
        message: json?.error ?? `Request failed (${res.status})`,
        variant: "error",
      });
    }
  }

  useEffect(() => {
    fetch("/api/rewards/redeem/pending", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(credentials),
    })
      .then((res) => res.json().catch(() => null) as Promise<{ success: boolean; data?: { redemptions: Redemption[]; counts: { pending: number; paid: number; cancelled: number } }; error?: string } | null>)
      .then((json) => {
        if (json?.success && json.data) {
          setRows(json.data.redemptions);
          setCounts(json.data.counts);
        }
      })
      .catch(() => undefined);
  }, [credentials, notify]);

  async function refresh() {
    setLoading(true);
    try {
      await load();
    } finally {
      setLoading(false);
    }
  }

  async function pay(id: string) {
    if (!publicKey || !signTransaction) return;
    setPhase({ kind: "working", id, label: "Preparing…" });
    setLastSig(null);
    try {
      const prep = await fetch("/api/rewards/redeem/prepare", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...credentials, id }),
      });
      const prepJson = await prep.json().catch(() => null);
      if (!prep.ok || !prepJson?.success) {
        throw new Error(prepJson?.error ?? `Preparation failed (${prep.status})`);
      }
      // Freshness is enforced server-side: an expired blockhash fails at
      // broadcast with a retryable error, so no client clock check here.
      setPhase({ kind: "working", id, label: "Waiting for wallet…" });
      const signedBase64 = await signSerializedBase64(
        signTransaction as AnySigner,
        null,
        prepJson.data.txBase64 as string
      );
      setPhase({ kind: "working", id, label: "Broadcasting…" });
      const sub = await fetch("/api/rewards/redeem/submit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...credentials, id, signedTxBase64: signedBase64 }),
      });
      const subJson = await sub.json().catch(() => null);
      if (!sub.ok || !subJson?.success) {
        throw new Error(subJson?.error ?? `Broadcast failed (${sub.status})`);
      }
      setLastSig(subJson.data.signature as string);
      notify({ title: "Redemption paid", message: shortenAddress(subJson.data.signature as string, 10), variant: "success" });
      await load();
    } catch (err) {
      notify({ title: "Payment failed", message: err instanceof Error ? err.message : String(err), variant: "error" });
    } finally {
      setPhase({ kind: "idle" });
    }
  }

  async function refund(id: string) {
    setPhase({ kind: "working", id, label: "Refunding…" });
    try {
      const res = await fetch("/api/rewards/redeem/refund", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...credentials, id }),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.success) {
        throw new Error(json?.error ?? `Refund failed (${res.status})`);
      }
      notify({ title: "Points refunded", message: `${json.data.pointsRefunded} pts back to the wallet.`, variant: "success" });
      await load();
    } catch (err) {
      notify({ title: "Refund failed", message: err instanceof Error ? err.message : String(err), variant: "error" });
    } finally {
      setPhase({ kind: "idle" });
    }
  }

  const isOperator = connected && publicKey !== null;

  return (
    <GlassCard>
      <div className="flex items-center justify-between mb-4">
        <SectionHeading title="Rewards Redemptions" icon={<TokenomicsIcon />} />
        <div className="flex items-center gap-2">
          <Badge variant="amber">{counts.pending} pending</Badge>
          <Button variant="ghost" size="sm" onClick={() => void refresh()} disabled={loading}>
            {loading ? "Refreshing..." : "Refresh"}
          </Button>
        </div>
      </div>

      <p className="muted-text text-xs mb-4 leading-relaxed">
        Users redeem points for treasury MULO after graduation. Paying builds an
        unsigned transfer you sign here — points return to the user on refund,
        never vanish.
      </p>

      {!isOperator && (
        <p className="muted-text text-xs mb-4">Connect the operator wallet to pay or refund.</p>
      )}

      {lastSig && (
        <div className="mb-3 p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30">
          <p className="text-emerald-300 text-xs font-bold mb-1">Payout confirmed</p>
          <a href={`${EXPLORER_BASE_URL}/tx/${lastSig}`} target="_blank" rel="noopener noreferrer" className="text-xs text-emerald-100 underline break-all">
            {lastSig}
          </a>
        </div>
      )}

      {rows.length === 0 && (
        <p className="muted-text text-xs">No redemptions yet.</p>
      )}

      <div className="space-y-2">
        {rows.map((r) => {
          const busy = phase.kind === "working" && phase.id === r.id;
          return (
            <div key={r.id} className="p-3 rounded-xl bg-black/30 border border-white/5">
              <div className="flex items-center justify-between gap-2 mb-1">
                <span className="font-mono text-xs text-foreground">{r.id}</span>
                <Badge variant={r.status === "paid" ? "green" : r.status === "cancelled" ? "red" : "amber"}>
                  {r.status}
                </Badge>
              </div>
              <div className="flex items-center gap-1.5 text-xs muted-text mb-2">
                <span className="font-mono text-foreground">{shortenAddress(r.wallet)}</span>
                <CopyButton value={r.wallet} className="!p-0" />
                <span>·</span>
                <span className="tabular-nums">{formatNumber(r.points, 0)} pts → {muloUi(r.muloBaseUnits)} MULO</span>
              </div>
              {r.paidSig && (
                <a href={`${EXPLORER_BASE_URL}/tx/${r.paidSig}`} target="_blank" rel="noopener noreferrer" className="text-[0.65rem] text-emerald-200/80 underline break-all block mb-2">
                  {r.paidSig}
                </a>
              )}
              {r.status === "pending" && (
                <>
                  {phase.kind === "confirm-refund" && phase.id === r.id ? (
                    <div className="flex gap-2">
                      <Button variant="gold" size="sm" className="flex-1" onClick={() => void refund(r.id)} disabled={busy || !isOperator}>
                        Confirm refund
                      </Button>
                      <Button variant="ghost" size="sm" onClick={() => setPhase({ kind: "idle" })}>
                        Cancel
                      </Button>
                    </div>
                  ) : (
                    <div className="flex gap-2">
                      <Button variant="gold" size="sm" className="flex-1" onClick={() => void pay(r.id)} disabled={busy || !isOperator}>
                        {phase.kind === "working" && phase.id === r.id ? phase.label : `Pay ${muloUi(r.muloBaseUnits)} MULO`}
                      </Button>
                      <Button variant="ghost" size="sm" onClick={() => setPhase({ kind: "confirm-refund", id: r.id })} disabled={busy || !isOperator}>
                        Refund
                      </Button>
                    </div>
                  )}
                </>
              )}
            </div>
          );
        })}
      </div>
    </GlassCard>
  );
}
