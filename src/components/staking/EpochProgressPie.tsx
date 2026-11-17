"use client";

import { useEffect, useState } from "react";
import { useConnection } from "@solana/wallet-adapter-react";

interface EpochInfo {
  epoch: number;
  slotIndex: number;
  slotsInEpoch: number;
  absoluteSlot: number;
}

export function EpochProgressPie({ label = "Epoch progress" }: { label?: string }) {
  const { connection } = useConnection();
  const [info, setInfo] = useState<EpochInfo | null>(null);

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      try {
        const i = await connection.getEpochInfo("confirmed");
        if (cancelled) return;
        setInfo({
          epoch: i.epoch,
          slotIndex: i.slotIndex,
          slotsInEpoch: i.slotsInEpoch,
          absoluteSlot: i.absoluteSlot,
        });
      } catch {
        // non-fatal
      }
    };
    void load();
    const t = setInterval(() => void load(), 30_000);
    return () => {
      cancelled = true;
      clearInterval(t);
    };
  }, [connection]);

  const pct = info && info.slotsInEpoch > 0 ? info.slotIndex / info.slotsInEpoch : 0;
  const r = 40;
  const c = 2 * Math.PI * r;
  const dash = c * pct;
  const gap = c - dash;

  return (
    <div className="flex items-center gap-3">
      <svg width="96" height="96" viewBox="0 0 100 100" className="shrink-0">
        <circle cx="50" cy="50" r={r} fill="none" stroke="rgba(255,255,255,0.08)" strokeWidth="10" />
        <circle
          cx="50"
          cy="50"
          r={r}
          fill="none"
          stroke="#d4af37"
          strokeWidth="10"
          strokeDasharray={`${dash} ${gap}`}
          strokeDashoffset={c / 4}
          strokeLinecap="round"
          transform="rotate(-90 50 50)"
        />
        <text x="50" y="46" textAnchor="middle" className="fill-foreground" style={{ fontSize: 12, fontWeight: 700 }}>
          {Math.round(pct * 100)}%
        </text>
        <text x="50" y="60" textAnchor="middle" className="fill-muted" style={{ fontSize: 8 }}>
          epoch {info?.epoch ?? "—"}
        </text>
      </svg>
      <div className="text-xs space-y-0.5">
        <div className="font-semibold text-foreground">{label}</div>
        <div className="muted-text">Slot {info?.slotIndex.toLocaleString() ?? "—"} / {info?.slotsInEpoch.toLocaleString() ?? "—"}</div>
        <div className="muted-text">Epoch {info?.epoch ?? "—"} · {Math.round(pct * 100)}% complete</div>
        <div className="muted-text text-[0.6rem]">Rewards distribute at epoch boundary.</div>
      </div>
    </div>
  );
}
