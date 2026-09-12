"use client";

import { useState, useEffect } from "react";
import {
  NETWORK_DISPLAY,
  DEMO_MODE,
  SOCIAL_LINKS,
  MULO_MINT,
} from "@/lib/constants";
import { MULOCOIN } from "@/lib/mulocoin";
import { useWalletConnection } from "@/hooks/useWalletConnection";
import { shortenAddress, explorerAccountUrl } from "@/lib/formatting";
import { GlassCard } from "@/components/ui/GlassCard";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { CopyButton } from "@/components/ui/CopyButton";
import { SectionHeading } from "@/components/ui/SectionHeading";
import { PageHeader } from "@/components/ui/PageHeader";
import { SlippageSelector } from "@/components/ui/SlippageSelector";
import { useToast } from "@/components/ui/toast";

function ConfigRow({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex items-center justify-between py-2 border-b border-white/5 last:border-0">
      <span className="muted-text text-sm">{label}</span>
      <div className="flex items-center gap-2">{children}</div>
    </div>
  );
}

interface SyncCheck {
  name: string;
  ok: boolean;
  fact: string;
}

interface SyncData {
  demoMode: boolean;
  summary: {
    status: string;
    tradingEnabled: boolean;
    synchronizationMatch: boolean;
    reason: string | null;
  };
  provider: {
    network: string | null;
    programId: string | null;
    version: string | null;
  };
  market: {
    exists: boolean;
    active: boolean;
    bondingCurve: string | null;
    priceSol: number;
    virtualSolReserves: number;
    progress: number;
    graduated: boolean;
  };
  sync: { curveAddressMatches: boolean; programIdMatches: boolean };
  checks: SyncCheck[];
}

export function SettingsPageClient() {
  const { walletState } = useWalletConnection();
  const { notify } = useToast();
  const [slippage, setSlippage] = useState<number>(MULOCOIN.defaultSlippage);
  const [notificationsEnabled, setNotificationsEnabled] = useState(false);
  const [sync, setSync] = useState<SyncData | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/mulocoin/config")
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => {
        if (!cancelled && json?.data) setSync(json.data as SyncData);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, []);

  function handleToggleNotifications() {
    if (!notificationsEnabled) {
      if (!("Notification" in window)) {
        notify({
          title: "Notifications unavailable",
          message: "Your browser does not support desktop notifications.",
          variant: "warning",
        });
        return;
      }
      Notification.requestPermission().then((permission) => {
        if (permission === "granted") {
          setNotificationsEnabled(true);
          notify({
            title: "Notifications enabled",
            message: "You will receive browser notifications for price alerts.",
            variant: "success",
          });
        } else {
          notify({
            title: "Notifications blocked",
            message:
              "Permission was denied. You can enable it later in browser settings.",
            variant: "error",
          });
        }
      });
    } else {
      setNotificationsEnabled(false);
    }
  }

  const socialEntries = Object.entries(SOCIAL_LINKS) as [
    string,
    string,
  ][];

  return (
    <main className="space-y-6" aria-label="Settings">
      <PageHeader
        image={{
          src: "/branding/mulocoin-art-4.jpg",
          alt: "MuloCoin art",
          width: 349,
          height: 310,
        }}
        title="Settings"
        subtitle="Wallet, trading and notification preferences for your MuloCoin account."
      />

      <GlassCard>
        <SectionHeading title="Network &amp; Wallet" />
        <div className="space-y-4">
          <div className="flex items-center gap-3">
            <span className="muted-text text-sm">Network</span>
            <Badge variant="green" pulse>
              {NETWORK_DISPLAY}
            </Badge>
          </div>

          <div className="border-t border-white/5 pt-4">
            <span className="muted-text text-sm block mb-2">Wallet</span>
            {walletState.connected && walletState.publicKey ? (
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-sm font-mono text-foreground">
                  {shortenAddress(walletState.publicKey)}
                </span>
                <CopyButton
                  value={walletState.publicKey}
                  className="!text-muted"
                />
                <a
                  href={explorerAccountUrl(walletState.publicKey)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-xs text-gold hover:text-gold-strong transition-colors"
                >
                  View on Explorer
                </a>
              </div>
            ) : (
              <p className="muted-text text-sm">No wallet connected</p>
            )}
          </div>
        </div>
      </GlassCard>

      <GlassCard>
        <SectionHeading title="Trading Preferences" />
        <div className="space-y-3">
          <SlippageSelector value={slippage} onChange={setSlippage} />
          <p className="muted-text text-xs">
            Default slippage: {(slippage * 100).toFixed(1)}% (currently a local
            preference)
          </p>
        </div>
      </GlassCard>

      <GlassCard>
        <SectionHeading title="Notifications" />
        <div className="space-y-4">
          <div className="flex items-center gap-3">
            <Button variant="ghost" onClick={handleToggleNotifications}>
              {notificationsEnabled ? "Disable" : "Enable"} Notifications
            </Button>
            {notificationsEnabled ? (
              <Badge variant="green" pulse>
                Browser notifications enabled
              </Badge>
            ) : (
              <Badge variant="gray">Notifications off</Badge>
            )}
          </div>
          <p className="muted-text text-xs">
            Price alerts are stored in your browser localStorage and persist
            across sessions.
          </p>
        </div>
      </GlassCard>

      <GlassCard>
        <SectionHeading title="Configuration Status" />
        <div className="space-y-0">
          <ConfigRow label="API Keys">
            <Badge variant="gray">Server-side only (HELIUS_API_KEY)</Badge>
          </ConfigRow>

          <ConfigRow label="Integration">
            <Badge variant="gray">Server-side configuration</Badge>
          </ConfigRow>

          <ConfigRow label="Data Mode">
            {DEMO_MODE ? (
              <Badge variant="amber">
                Preview Mode (NEXT_PUBLIC_DEMO_MODE=true — set false for production)
              </Badge>
            ) : (
              <Badge variant="green">Production</Badge>
            )}
          </ConfigRow>

          <ConfigRow label="Community Links">
            <div className="flex flex-col items-end gap-1">
              {socialEntries.map(([key, url]) => (
                <div key={key} className="flex items-center gap-2">
                  <span className="muted-text text-xs capitalize">{key}</span>
                  {url ? (
                    <Badge variant="green">Configured</Badge>
                  ) : (
                    <Badge variant="gray">Not set</Badge>
                  )}
                </div>
              ))}
            </div>
          </ConfigRow>

          <ConfigRow label="Mint">
            <div className="flex items-center gap-2">
              <span className="text-xs font-mono text-muted">
                {shortenAddress(MULO_MINT)}
              </span>
              <CopyButton value={MULO_MINT} className="!text-muted" />
            </div>
          </ConfigRow>
        </div>
      </GlassCard>

      <GlassCard>
        <SectionHeading title="Integration Sync" />
        <p className="muted-text text-xs mb-2">
          Live comparison of what the trading backend reports versus what
          MuloCoin requires before trading is enabled.
        </p>
        <div className="space-y-0">
          {sync ? (
            <>
              <ConfigRow label="Overall sync">
                <Badge
                  variant={
                    sync.summary.synchronizationMatch ? "green" : "amber"
                  }
                >
                  {sync.summary.synchronizationMatch
                    ? "Synchronized"
                    : sync.summary.status === "synchronized"
                      ? "Synchronized"
                      : "Waiting"}
                </Badge>
              </ConfigRow>
              {sync.checks.map((c) => (
                <ConfigRow key={c.name} label={c.name}>
                  <Badge variant={c.ok ? "green" : "gray"}>
                    {c.ok ? "Pass" : "Pending"}
                  </Badge>
                </ConfigRow>
              ))}
              <ConfigRow label="Last check">
                <span className="text-xs muted-text">live</span>
              </ConfigRow>
            </>
          ) : (
            <p className="muted-text text-xs py-2">
              Loading integration status…
            </p>
          )}
        </div>
      </GlassCard>

      <GlassCard>
        <SectionHeading title="About" />
        <div className="space-y-3">
          <p className="text-sm text-foreground">
            MuloCoin Dashboard — a community-driven digital asset dashboard on
            Solana Mainnet Beta.
          </p>
          <p className="muted-text text-xs leading-relaxed">
            Blockchain values shown only from verified on-chain sources. Risk
            analysis is informational.
          </p>
        </div>
      </GlassCard>
    </main>
  );
}
