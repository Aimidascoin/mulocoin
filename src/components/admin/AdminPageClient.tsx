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
import { ShieldIcon } from "@/components/ui/icons";
import { MuvaRecoverySection } from "@/components/admin/MuvaRecoverySection";

const LS_KEY = "admin_auth";

interface StoredAuth {
  address: string;
  nonce: string;
  signature: string;
}

interface NonceData {
  nonce: string;
  message: string;
  expiresAt: number;
}

interface DashboardData {
  authorizedWallet: string;
  network: { display: string; target: string };
  mint: string;
  creatorWallet: string;
  config: Record<string, unknown>;
  provider: Record<string, unknown>;
}

function loadAuth(): StoredAuth | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = localStorage.getItem(LS_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as StoredAuth;
    if (parsed.address && parsed.nonce && parsed.signature) return parsed;
    return null;
  } catch {
    return null;
  }
}

function saveAuth(auth: StoredAuth) {
  localStorage.setItem(LS_KEY, JSON.stringify(auth));
}

function clearStoredAuth() {
  localStorage.removeItem(LS_KEY);
}

function ProviderCheckRow({
  label,
  value,
}: {
  label: string;
  value: unknown;
}) {
  const icon =
    value === true ? (
      <span className="text-emerald-400" aria-label="yes">&#10003;</span>
    ) : value === false ? (
      <span className="text-red-400" aria-label="no">&#10007;</span>
    ) : (
      <span className="text-gray-500" aria-label="unknown">&mdash;</span>
    );
  return (
    <div className="flex items-center justify-between py-2 border-b border-white/5 last:border-0">
      <span className="muted-text text-sm">{label}</span>
      <span className="text-sm font-medium text-foreground flex items-center gap-2">
        {typeof value === "string" ? (
          <span className="font-mono text-xs">{value}</span>
        ) : (
          icon
        )}
      </span>
    </div>
  );
}

function ActionCard({
  title,
  description,
  endpoint,
  credentials,
  onResult,
  onError,
}: {
  title: string;
  description: string;
  endpoint: string;
  credentials: StoredAuth | null;
  onResult: (data: unknown) => void;
  onError: (msg: string) => void;
}) {
  const [loading, setLoading] = useState(false);

  async function handleClick() {
    if (!credentials) return;
    setLoading(true);
    try {
      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(credentials),
      });
      const json = await res.json().catch(() => null);
      if (!json?.success) {
        onError(json?.error ?? `Request failed (${res.status})`);
        return;
      }
      onResult(json.data);
    } catch (err) {
      onError(err instanceof Error ? err.message : "Request failed");
    } finally {
      setLoading(false);
    }
  }

  return (
    <GlassCard>
      <h4 className="text-sm font-bold uppercase tracking-widest text-foreground mb-1">
        {title}
      </h4>
      <p className="muted-text text-xs mb-4 leading-relaxed">{description}</p>
      <Button
        variant="gold"
        size="sm"
        disabled={!credentials || loading}
        onClick={() => {
          void handleClick();
        }}
        className="w-full"
      >
        {loading ? "Processing..." : title}
      </Button>
    </GlassCard>
  );
}

export function AdminPageClient() {
  const { walletState } = useWalletConnection();
  const { signMessage } = useWallet();
  const { notify } = useToast();

  const [auth, setAuth] = useState<StoredAuth | null>(null);
  const [dashboard, setDashboard] = useState<DashboardData | null>(null);
  const [authLoading, setAuthLoading] = useState(false);
  const [challenge, setChallenge] = useState<NonceData | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);
  const [dashLoading, setDashLoading] = useState(false);

  const [buybackResult, setBuybackResult] = useState<unknown | null>(null);
  const [withdrawResult, setWithdrawResult] = useState<unknown | null>(null);
  const [configResult, setConfigResult] = useState<unknown | null>(null);

  const isConnected = walletState.connected && walletState.publicKey;
  const isCreator = walletState.publicKey === CREATOR_WALLET;
  const isVerified = !!auth && !!dashboard;

  const fetchDashboard = useCallback(
    async (credentials: StoredAuth) => {
      setDashLoading(true);
      try {
        const res = await fetch("/api/admin/dashboard", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(credentials),
        });
        const json = await res.json().catch(() => null);
        if (!json?.success) {
          if (res.status === 403) {
            clearStoredAuth();
            setAuth(null);
            notify({
              title: "Session expired",
              message: json?.error ?? "Authentication failed.",
              variant: "warning",
            });
          }
          return;
        }
        setDashboard(json.data as DashboardData);
      } catch {
        clearStoredAuth();
        setAuth(null);
      } finally {
        setDashLoading(false);
      }
    },
    [notify],
  );

  useEffect(() => {
    const timer = setTimeout(() => {
      if (isCreator && !auth) {
        const stored = loadAuth();
        if (stored && stored.address === walletState.publicKey) {
          setAuth(stored);
          void fetchDashboard(stored);
        }
      }
      if (!isCreator) {
        setAuth(null);
        setDashboard(null);
      }
    }, 0);
    return () => clearTimeout(timer);
  }, [isCreator, auth, walletState.publicKey, fetchDashboard]);

  async function handleRequestChallenge() {
    if (!walletState.publicKey) return;
    setAuthLoading(true);
    setAuthError(null);
    setChallenge(null);
    try {
      const res = await fetch("/api/admin/nonce", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ address: walletState.publicKey }),
      });
      const json = await res.json().catch(() => null);
      if (!json?.success) {
        setAuthError(json?.error ?? "Failed to generate challenge.");
        return;
      }
      setChallenge(json.data as NonceData);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : "Failed to request challenge.");
    } finally {
      setAuthLoading(false);
    }
  }

  async function handleSignAndAuthenticate() {
    if (!challenge || !walletState.publicKey || !signMessage) return;
    setAuthLoading(true);
    setAuthError(null);
    try {
      const bytes = new TextEncoder().encode(challenge.message);
      const sig = await signMessage(bytes);
      const signature = btoa(String.fromCharCode(...new Uint8Array(sig)));

      const credentials: StoredAuth = {
        address: walletState.publicKey,
        nonce: challenge.nonce,
        signature,
      };

      const res = await fetch("/api/admin/dashboard", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(credentials),
      });
      const json = await res.json().catch(() => null);
      if (!json?.success) {
        setAuthError(json?.error ?? `Authentication failed (${res.status}).`);
        return;
      }

      saveAuth(credentials);
      setAuth(credentials);
      setDashboard(json.data as DashboardData);
      setChallenge(null);
      notify({
        title: "Authenticated",
        message: "Admin access verified successfully.",
        variant: "success",
      });
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : "Signing failed.");
    } finally {
      setAuthLoading(false);
    }
  }

  function handleSignOut() {
    clearStoredAuth();
    setAuth(null);
    setDashboard(null);
    setChallenge(null);
    setAuthError(null);
    setBuybackResult(null);
    setWithdrawResult(null);
    setConfigResult(null);
  }

  function handleActionError(msg: string) {
    notify({ title: "Action failed", message: msg, variant: "error" });
  }

  const config = dashboard?.config as Record<string, number> | undefined;
  const provider = dashboard?.provider;

  return (
    <main className="space-y-6" aria-label="Admin">
      <GlassCard>
        <SectionHeading
          title="Admin Panel"
          icon={<ShieldIcon />}
          right={
            !isConnected ? (
              <Badge variant="gray">No Wallet</Badge>
            ) : !isCreator ? (
              <Badge variant="red">Restricted</Badge>
            ) : isVerified ? (
              <Badge variant="green">Verified</Badge>
            ) : (
              <Badge variant="amber">Unauthenticated</Badge>
            )
          }
        />
      </GlassCard>

      {!isConnected && (
        <GlassCard>
          <p className="text-sm text-center muted-text py-4">
            Connect your creator wallet to access admin controls.
          </p>
        </GlassCard>
      )}

      {isConnected && !isCreator && (
        <GlassCard>
          <p className="text-sm text-foreground text-center font-medium mb-2">
            This wallet is not the authorized creator wallet.
          </p>
          <div className="flex items-center justify-center gap-2 mb-1">
            <span className="font-mono text-sm muted-text">
              {shortenAddress(walletState.publicKey ?? "")}
            </span>
            {walletState.publicKey && (
              <CopyButton
                value={walletState.publicKey}
                className="!text-muted"
              />
            )}
          </div>
          <p className="text-xs muted-text text-center mt-2">
            Required: {shortenAddress(CREATOR_WALLET)}
          </p>
        </GlassCard>
      )}

      {isConnected && isCreator && !isVerified && (
        <>
          <GlassCard>
            <div className="space-y-4">
              <p className="muted-text text-xs leading-relaxed">
                Cryptographic wallet authentication is required to access admin
                controls. Your wallet will sign a server-generated challenge
                message.
              </p>

              {!challenge && (
                <Button
                  variant="gold"
                  disabled={authLoading}
                  onClick={() => {
                    void handleRequestChallenge();
                  }}
                  className="w-full"
                >
                  {authLoading ? "Requesting challenge..." : "Authenticate"}
                </Button>
              )}

              {challenge && (
                <div className="space-y-3">
                  <div className="p-3 rounded-lg bg-black/30 border border-white/5">
                    <p className="muted-text text-[0.65rem] uppercase tracking-widest mb-1">
                      Message to sign
                    </p>
                    <pre className="text-xs text-foreground font-mono whitespace-pre-wrap break-all">
                      {challenge.message}
                    </pre>
                  </div>
                  <Button
                    variant="gold"
                    disabled={authLoading}
                    onClick={() => {
                      void handleSignAndAuthenticate();
                    }}
                    className="w-full"
                  >
                    {authLoading ? "Signing..." : "Sign & Authenticate"}
                  </Button>
                </div>
              )}

              {authError && (
                <p className="text-xs text-red-400 text-center">{authError}</p>
              )}
            </div>
          </GlassCard>

          <GlassCard>
            <SectionHeading title="Provider Preview (Read-Only)" />
            <p className="muted-text text-xs mb-4">
              Connect and authenticate to view live provider status.
            </p>
            <div className="space-y-2">
              <ProviderCheckRow label="Network" value={"mainnet-beta"} />
              <ProviderCheckRow label="Mint" value={shortenAddress(CREATOR_WALLET)} />
              <ProviderCheckRow label="Trading Enabled" value={null} />
              <ProviderCheckRow label="RPC Connected" value={null} />
            </div>
          </GlassCard>
        </>
      )}

      {isConnected && isCreator && isVerified && (
        <>
          <GlassCard>
            <div className="flex items-center justify-between mb-4">
              <SectionHeading title="Dashboard Overview" />
              <Button variant="ghost" size="sm" onClick={handleSignOut}>
                Sign out
              </Button>
            </div>
            {dashLoading ? (
              <p className="muted-text text-xs">Refreshing...</p>
            ) : (
              <div className="space-y-4">
                <div className="grid grid-cols-2 gap-3">
                  <div className="p-3 rounded-lg bg-black/30 border border-white/5">
                    <p className="muted-text text-[0.65rem] uppercase tracking-widest mb-1">
                      Network
                    </p>
                    <p className="text-sm font-semibold text-foreground">
                      {dashboard?.network?.display ?? "--"}
                    </p>
                  </div>
                  <div className="p-3 rounded-lg bg-black/30 border border-white/5">
                    <p className="muted-text text-[0.65rem] uppercase tracking-widest mb-1">
                      Authorized Wallet
                    </p>
                    <p className="text-sm font-mono text-foreground truncate">
                      {shortenAddress(dashboard?.authorizedWallet ?? "")}
                    </p>
                  </div>
                  <div className="p-3 rounded-lg bg-black/30 border border-white/5">
                    <p className="muted-text text-[0.65rem] uppercase tracking-widest mb-1">
                      Mint
                    </p>
                    <div className="flex items-center gap-1.5">
                      <span className="text-sm font-mono text-foreground truncate">
                        {shortenAddress(dashboard?.mint ?? "")}
                      </span>
                      {dashboard?.mint && (
                        <CopyButton
                          value={dashboard.mint}
                          className="!text-muted !p-0"
                        />
                      )}
                    </div>
                  </div>
                  <div className="p-3 rounded-lg bg-black/30 border border-white/5">
                    <p className="muted-text text-[0.65rem] uppercase tracking-widest mb-1">
                      Creator Wallet
                    </p>
                    <div className="flex items-center gap-1.5">
                      <span className="text-sm font-mono text-foreground truncate">
                        {shortenAddress(dashboard?.creatorWallet ?? "")}
                      </span>
                      {dashboard?.creatorWallet && (
                        <CopyButton
                          value={dashboard.creatorWallet}
                          className="!text-muted !p-0"
                        />
                      )}
                    </div>
                  </div>
                </div>

                {config && (
                  <div>
                    <p className="muted-text text-[0.65rem] uppercase tracking-widest mb-2">
                      Fee Configuration
                    </p>
                    <div className="grid grid-cols-2 gap-2">
                      {Object.entries(config).map(([key, val]) => (
                        <div
                          key={key}
                          className="flex items-center justify-between p-2 rounded bg-black/20 border border-white/5"
                        >
                          <span className="text-[0.65rem] muted-text truncate mr-2">
                            {key}
                          </span>
                          <span className="text-xs font-mono text-foreground tabular-nums">
                            {typeof val === "number"
                              ? formatNumber(val, 4)
                              : String(val ?? "--")}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {provider && (
                  <div>
                    <p className="muted-text text-[0.65rem] uppercase tracking-widest mb-2">
                      Provider Verification
                    </p>
                    <div className="space-y-0">
                      <ProviderCheckRow
                        label="Trading Enabled"
                        value={provider.tradingEnabled}
                      />
                      <ProviderCheckRow
                        label="RPC Connected"
                        value={provider.rpcConnected}
                      />
                      <ProviderCheckRow
                        label="RPC Network Verified"
                        value={provider.rpcNetworkVerified}
                      />
                      <ProviderCheckRow
                        label="Provider Reachable"
                        value={provider.providerReachable}
                      />
                      <ProviderCheckRow
                        label="Provider Network"
                        value={provider.providerNetwork}
                      />
                      <ProviderCheckRow
                        label="Network Match"
                        value={provider.networkMatch}
                      />
                      <ProviderCheckRow
                        label="Program Verified"
                        value={provider.programVerified}
                      />
                      <ProviderCheckRow
                        label="Market Exists"
                        value={provider.marketExists}
                      />
                      <ProviderCheckRow
                        label="Market Active"
                        value={provider.marketActive}
                      />
                    </div>
                  </div>
                )}
              </div>
            )}
          </GlassCard>

          <div className="grid lg:grid-cols-3 gap-5">
            <ActionCard
              title="Automatic Buyback"
              description="Trigger the automated buyback execution flow. The trading provider will attempt a programmatic token buyback if the vault threshold is met."
              endpoint="/api/admin/buyback"
              credentials={auth}
              onResult={(data) => {
                setBuybackResult(data);
                notify({ title: "Buyback result", variant: "info" });
              }}
              onError={handleActionError}
            />
            <ActionCard
              title="Withdraw to Creator"
              description="Initiate a creator vault withdrawal. SOL fees accumulated from trading activity will be transferred to the creator wallet."
              endpoint="/api/admin/withdraw"
              credentials={auth}
              onResult={(data) => {
                setWithdrawResult(data);
                notify({ title: "Withdrawal result", variant: "info" });
              }}
              onError={handleActionError}
            />
            <ActionCard
              title="Trading Config"
              description="View current on-chain trading parameters. Configuration is applied by the trading program and requires a verified mainnet deployment."
              endpoint="/api/admin/config"
              credentials={auth}
              onResult={(data) => {
                setConfigResult(data);
                notify({ title: "Config loaded", variant: "info" });
              }}
              onError={handleActionError}
            />
          </div>

          <MuvaRecoverySection credentials={auth} />

          {buybackResult && (
            <GlassCard>
              <SectionHeading title="Buyback Result" />
              <ActionResult data={buybackResult} />
            </GlassCard>
          )}
          {withdrawResult && (
            <GlassCard>
              <SectionHeading title="Withdrawal Result" />
              <ActionResult data={withdrawResult} />
            </GlassCard>
          )}
          {configResult && (
            <GlassCard>
              <SectionHeading title="Config Result" />
              <ActionResult data={configResult} />
            </GlassCard>
          )}

          <GlassCard>
            <p className="muted-text text-xs text-center leading-relaxed">
              Signing is required for every admin action. All paths are
              server-authorized and verified against the creator wallet.
            </p>
          </GlassCard>
        </>
      )}
    </main>
  );
}

function ActionResult({ data }: { data: unknown }) {
  const obj = data as Record<string, unknown>;
  const status = obj?.status as string | undefined;
  const reason = (obj?.reason ?? obj?.note) as string | undefined;

  return (
    <div className="space-y-2">
      {status && (
        <div className="flex items-center gap-2">
          <span className="muted-text text-xs">Status:</span>
          <Badge
            variant={
              status === "success"
                ? "green"
                : status === "not-enabled"
                  ? "amber"
                  : status === "readonly"
                    ? "gold"
                    : "gray"
            }
          >
            {status}
          </Badge>
        </div>
      )}
      {reason && (
        <p className="text-xs text-foreground leading-relaxed">{reason}</p>
      )}
      {obj?.config != null && typeof obj.config === "object" && (
        <div className="mt-2 space-y-1">
          {(Object.entries(obj.config as Record<string, unknown>) as [string, unknown][]).map(
            ([key, val]) => (
              <div
                key={key}
                className="flex items-center justify-between text-xs py-1 border-b border-white/5 last:border-0"
              >
                <span className="muted-text">{key}</span>
                <span className="font-mono text-foreground">
                  {typeof val === "number" ? formatNumber(val, 4) : String(val ?? "--")}
                </span>
              </div>
            ),
          )}
        </div>
      )}
      {!status && !reason && (
        <pre className="text-xs text-foreground font-mono whitespace-pre-wrap break-all">
          {JSON.stringify(data, null, 2)}
        </pre>
      )}
    </div>
  );
}
