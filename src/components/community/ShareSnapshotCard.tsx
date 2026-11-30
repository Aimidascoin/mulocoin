"use client";

import { useEffect, useState } from "react";
import { useToast } from "@/components/ui/toast";
import { GlassCard } from "@/components/ui/GlassCard";
import { Button } from "@/components/ui/Button";
import { SectionHeading } from "@/components/ui/SectionHeading";
import { sharedGet } from "@/lib/http/shared-get";

const CARD_PATH = "/api/mulocoin/share-card";
const SITE_URL = "https://www.mulocoin.online";

interface SnapshotNumbers {
  priceUsd: number | null;
  curvePct: number | null;
  holderCount: number | null;
  rugcheckScore: number | null;
}

function buildPostText(s: SnapshotNumbers | null): string {
  const price =
    s?.priceUsd !== null && s?.priceUsd !== undefined && Number.isFinite(s.priceUsd)
      ? `$${s.priceUsd.toPrecision(3)}`
      : "price pending";
  const curve =
    s?.curvePct !== null && s?.curvePct !== undefined && Number.isFinite(s.curvePct)
      ? `${s.curvePct.toFixed(2)}% to graduation`
      : "curve pending";
  const holders =
    s?.holderCount !== null && s?.holderCount !== undefined ? `${s.holderCount} holders` : "holders pending";
  const rug =
    s?.rugcheckScore !== null && s?.rugcheckScore !== undefined
      ? `RugCheck ${Math.round(s.rugcheckScore)}/100`
      : "RugCheck pending";
  return `MuloCoin ($MULO) daily — ${price} · ${curve} · ${holders} · ${rug}. Verify it all live: ${SITE_URL}`;
}

export function ShareSnapshotCard() {
  const { notify } = useToast();
  const [src, setSrc] = useState(CARD_PATH);
  const [postText, setPostText] = useState(buildPostText(null));
  const [downloading, setDownloading] = useState(false);

  useEffect(() => {
    sharedGet("/api/mulocoin/snapshot")
      .then((res) => res.json().catch(() => null) as Promise<{ success: boolean; data?: SnapshotNumbers } | null>)
      .then((json) => {
        if (json?.success && json.data) setPostText(buildPostText(json.data));
      })
      .catch(() => undefined);
  }, []);

  async function download() {
    setDownloading(true);
    try {
      const res = await fetch(src, { cache: "no-store" });
      if (!res.ok) throw new Error(`Card failed (${res.status})`);
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `mulocoin-snapshot-${new Date().toISOString().slice(0, 10)}.png`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      notify({ title: "Downloaded", message: "Attach the PNG to your post — X can't pull images from links.", variant: "success" });
    } catch (err) {
      notify({ title: "Download failed", message: err instanceof Error ? err.message : String(err), variant: "error" });
    } finally {
      setDownloading(false);
    }
  }

  async function copyText() {
    try {
      await navigator.clipboard.writeText(postText);
      notify({ title: "Copied", message: "Post text copied to clipboard.", variant: "success" });
    } catch {
      notify({ title: "Copy failed", message: "Select the text manually.", variant: "error" });
    }
  }

  const intentUrl = `https://twitter.com/intent/tweet?text=${encodeURIComponent(postText)}`;

  return (
    <GlassCard>
      <div className="flex items-center justify-between mb-3">
        <SectionHeading title="Daily Snapshot Card" />
        <Button variant="ghost" size="sm" onClick={() => setSrc(`${CARD_PATH}?t=${Date.now()}`)}>
          Refresh
        </Button>
      </div>
      <p className="text-xs muted-text mb-4 leading-relaxed">
        Today&apos;s numbers as a shareable image — regenerated live on every
        load. Download the PNG, then attach it to your post.
      </p>
      <div className="rounded-xl overflow-hidden border border-white/10 mb-4 bg-black/40">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={src} alt="MuloCoin daily snapshot card" className="w-full h-auto block" />
      </div>
      <p className="text-xs muted-text mb-3 leading-relaxed font-mono break-words">{postText}</p>
      <div className="flex flex-wrap gap-2">
        <Button variant="gold" size="sm" onClick={() => void download()} disabled={downloading}>
          {downloading ? "Downloading…" : "Download PNG"}
        </Button>
        <Button variant="ghost" size="sm" onClick={() => void copyText()}>
          Copy text
        </Button>
        <a
          href={intentUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="btn btn-ghost btn-sm"
        >
          Post to X
        </a>
      </div>
    </GlassCard>
  );
}
