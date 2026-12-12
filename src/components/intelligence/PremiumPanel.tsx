"use client";

import { useCallback, useEffect, useState } from "react";
import { useWallet } from "@solana/wallet-adapter-react";
import { useToast } from "@/components/ui/toast";
import { Button } from "@/components/ui/Button";
import { formatNumber, formatSolShort, shortenAddress } from "@/lib/formatting";
import {
  sparklineDomain,
  sparklinePoints,
} from "@/lib/intelligence/history-chart";
import { formatDateDMY } from "@/lib/staking/inception-growth";

/**
 * SOLMINER Pro unlock + gated rankings, rendered inside the validator
 * intelligence panel. The single recommendation stays free for everyone;
 * the full ranked list (and long history windows via the API) unlock when
 * the connected wallet either stakes >= the threshold via MuloCoin or
 * holds >= the threshold in MULO. Unlock = one signature (challenge),
 * verified server-side against live balances, yielding a 24h token.
 */

interface PremiumEligibilityInfo {
  entitled: boolean;
  stakeSol: number;
  muloBalance: number | null;
  qualifiedVia: "stake" | "hold" | "both" | null;
  minStakeSol: number;
  minMuloHold: number;
}

interface ValidatorRow {
  votePubkey: string;
  name: string | null;
  commission: number;
  score: number;
  confidence: string;
  netApyPct: number | null;
}

interface StoredToken {
  token: string;
  wallet: string;
  expiresAt: number;
}

const TOKEN_KEY = "mulocoin:premium:v1";

function toBase64(bytes: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < bytes.length; i += 1) binary += String.fromCharCode(bytes[i]);
  return btoa(binary);
}

function loadStoredToken(): StoredToken | null {
  try {
    const raw = window.localStorage.getItem(TOKEN_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as StoredToken;
    if (
      typeof parsed.token !== "string" ||
      typeof parsed.wallet !== "string" ||
      typeof parsed.expiresAt !== "number"
    ) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

function storeToken(stored: StoredToken): void {
  try {
    window.localStorage.setItem(TOKEN_KEY, JSON.stringify(stored));
  } catch {
    // ignore storage errors; unlock still works for this session
  }
}

function clearStoredToken(): void {
  try {
    window.localStorage.removeItem(TOKEN_KEY);
  } catch {
    // ignore
  }
}

export function PremiumPanel() {
  const { connected, publicKey, signMessage } = useWallet();
  const { notify } = useToast();
  const address = publicKey?.toBase58() ?? null;

  const [token, setToken] = useState<StoredToken | null>(null);
  const [active, setActive] = useState(false);
  const [eligibility, setEligibility] = useState<PremiumEligibilityInfo | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [expanded, setExpanded] = useState(false);
  const [rows, setRows] = useState<ValidatorRow[] | null>(null);
  const [analysed, setAnalysed] = useState<number | null>(null);
  const [premiumRequired, setPremiumRequired] = useState(false);
  const [rowsLoading, setRowsLoading] = useState(false);
  const [historyFor, setHistoryFor] = useState<string | null>(null);
  const [historyPoints, setHistoryPoints] = useState<
    Array<{ timestamp: number; score: number }> | null
  >(null);
  const [historyServedDays, setHistoryServedDays] = useState<number | null>(null);
  const [historyPremiumRequired, setHistoryPremiumRequired] = useState(false);
  const [historyLoading, setHistoryLoading] = useState(false);

  // Resume a previous unlock for this wallet, if the token still validates.
  useEffect(() => {
    let cancelled = false;
    const timer = setTimeout(() => {
      if (!address) {
        setToken(null);
        setActive(false);
        setEligibility(null);
        setRows(null);
        setExpanded(false);
        setHistoryFor(null);
        setHistoryPoints(null);
        return;
      }
      const stored = loadStoredToken();
      if (!stored || stored.wallet !== address || stored.expiresAt < Date.now()) {
        if (stored) clearStoredToken();
        setToken(null);
        setActive(false);
        return;
      }
      setToken(stored);
      void (async () => {
        try {
          const res = await fetch(
            `/api/ai/premium/status?wallet=${encodeURIComponent(address)}`,
            { headers: { authorization: `Bearer ${stored.token}` } }
          );
          const json = await res.json().catch(() => null);
          if (cancelled) return;
          if (json?.success && json.data?.entitled) {
            setActive(true);
          } else {
            clearStoredToken();
            setToken(null);
            setActive(false);
          }
        } catch {
          // Network hiccup: keep the stored token until expiry; the next
          // unlock attempt re-validates server-side anyway.
        }
      })();
    }, 0);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [address]);

  const unlock = useCallback(async () => {
    if (!address) return;
    if (!signMessage) {
      setError("This wallet cannot sign messages, so Pro cannot be unlocked with it.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const challengeRes = await fetch("/api/ai/premium/challenge", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ wallet: address }),
      });
      const challengeJson = await challengeRes.json().catch(() => null);
      if (!challengeRes.ok || !challengeJson?.success) {
        throw new Error(challengeJson?.error ?? `Challenge failed (${challengeRes.status})`);
      }
      const signature = toBase64(
        await signMessage(
          new TextEncoder().encode(challengeJson.data.message as string)
        )
      );
      const verifyRes = await fetch("/api/ai/premium/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          wallet: address,
          challenge: challengeJson.data.challenge,
          signature,
        }),
      });
      const verifyJson = await verifyRes.json().catch(() => null);
      if (!verifyRes.ok || !verifyJson?.success) {
        throw new Error(verifyJson?.error ?? `Unlock failed (${verifyRes.status})`);
      }
      const data = verifyJson.data as {
        entitled: boolean;
        token: string | null;
        expiresAt: number | null;
        eligibility: PremiumEligibilityInfo;
      };
      setEligibility(data.eligibility);
      if (data.entitled && data.token && data.expiresAt) {
        const stored: StoredToken = {
          token: data.token,
          wallet: address,
          expiresAt: data.expiresAt,
        };
        storeToken(stored);
        setToken(stored);
        setActive(true);
        notify({
          title: "SOLMINER Pro unlocked",
          message: `Full rankings unlocked for 24 hours (via ${data.eligibility.qualifiedVia === "both" ? "stake + holdings" : data.eligibility.qualifiedVia === "stake" ? "staking" : "holdings"}).`,
          variant: "success",
        });
      } else {
        clearStoredToken();
        setToken(null);
        setActive(false);
        notify({
          title: "Not quite there yet",
          message: "This wallet does not meet the stake-or-hold threshold yet — see progress below.",
          variant: "info",
        });
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      setError(message);
      notify({ title: "Unlock failed", message, variant: "error" });
    } finally {
      setBusy(false);
    }
  }, [address, signMessage, notify]);

  const loadRows = useCallback(async () => {
    setRowsLoading(true);
    setError(null);
    try {
      const headers: Record<string, string> = {};
      if (active && token) headers.authorization = `Bearer ${token.token}`;
      const res = await fetch("/api/ai/validators?all=1", { headers });
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.success) {
        throw new Error(json?.error ?? `Rankings failed (${res.status})`);
      }
      setRows(json.data.rows as ValidatorRow[]);
      setAnalysed(
        typeof json.data.analysed === "number" ? json.data.analysed : null
      );
      setPremiumRequired(Boolean(json.data.premiumRequired));
      setExpanded(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setRowsLoading(false);
    }
  }, [active, token]);

  const toggleHistory = useCallback(
    async (votePubkey: string) => {
      if (historyFor === votePubkey) {
        setHistoryFor(null);
        return;
      }
      setHistoryFor(votePubkey);
      setHistoryPoints(null);
      setHistoryLoading(true);
      setError(null);
      try {
        const headers: Record<string, string> = {};
        if (active && token) headers.authorization = `Bearer ${token.token}`;
        const res = await fetch(
          `/api/ai/history?votePubkey=${encodeURIComponent(votePubkey)}&days=90`,
          { headers }
        );
        const json = await res.json().catch(() => null);
        if (!res.ok || !json?.success) {
          throw new Error(json?.error ?? `History failed (${res.status})`);
        }
        const raw = (json.data?.history ?? []) as Array<{
          timestamp: number;
          score: number;
        }>;
        setHistoryPoints(
          raw.map((p) => ({ timestamp: p.timestamp, score: p.score }))
        );
        setHistoryServedDays(
          typeof json.data?.days === "number" ? json.data.days : null
        );
        setHistoryPremiumRequired(Boolean(json.data?.premiumRequired));
      } catch (err) {
        setError(err instanceof Error ? err.message : String(err));
      } finally {
        setHistoryLoading(false);
      }
    },
    [historyFor, active, token]
  );

  if (!connected || !address) return null;

  const minStakeSol = eligibility?.minStakeSol ?? 1;
  const minMuloHold = eligibility?.minMuloHold ?? 100_000;
  const sortedHistory = historyPoints
    ? [...historyPoints].sort((a, b) => a.timestamp - b.timestamp)
    : null;
  const historyCoords = sortedHistory ? sparklinePoints(sortedHistory) : [];
  const historyDomain = sortedHistory ? sparklineDomain(sortedHistory) : null;

  return (
    <div className="rounded-xl border border-white/10 bg-white/[0.02] p-3 space-y-2">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <div className="text-sm font-bold text-gold">SOLMINER Pro</div>
        {active ? (
          <span className="text-[0.62rem] font-semibold text-emerald-300">
            Pro active
            {token ? ` until ${new Date(token.expiresAt).toLocaleDateString()}` : ""}
          </span>
        ) : (
          <span className="text-[0.62rem] muted-text">Free tier</span>
        )}
      </div>

      <p className="text-[0.68rem] muted-text leading-relaxed">
        Your recommended validator above stays free. Pro unlocks the full
        ranked list and long validator history: stake at least{" "}
        {formatNumber(minStakeSol, 2)} SOL via MuloCoin or hold at least{" "}
        {formatNumber(minMuloHold, 0)} MULO, then unlock with one signature.
      </p>

      {eligibility && !eligibility.entitled && (
        <div className="text-[0.68rem] muted-text space-y-0.5">
          <div>
            Staked: {formatSolShort(eligibility.stakeSol)} SOL /{" "}
            {formatNumber(eligibility.minStakeSol, 2)} SOL
          </div>
          <div>
            MULO held:{" "}
            {eligibility.muloBalance !== null
              ? `${formatNumber(eligibility.muloBalance, 0)} / ${formatNumber(eligibility.minMuloHold, 0)}`
              : "unavailable right now"}
          </div>
        </div>
      )}

      {error && <div className="text-[0.68rem] text-red-300">{error}</div>}

      <div className="flex gap-2 flex-wrap">
        <Button size="sm" onClick={unlock} disabled={busy}>
          {busy
            ? "Awaiting signature…"
            : active
              ? "Refresh Pro access"
              : "Unlock with my wallet"}
        </Button>
        <Button
          size="sm"
          variant="ghost"
          onClick={loadRows}
          disabled={rowsLoading}
        >
          {rowsLoading
            ? "Loading…"
            : expanded
              ? "Refresh rankings"
              : active
                ? "Show full rankings"
                : "Show top 10 free"}
        </Button>
      </div>

      {expanded && rows && (
        <div className="space-y-1">
          <div className="max-h-80 overflow-y-auto space-y-1 pr-1">
            {rows.map((row, index) => (
              <div
                key={row.votePubkey}
                className="rounded-lg bg-black/30 border border-white/5"
              >
                <button
                  type="button"
                  onClick={() => void toggleHistory(row.votePubkey)}
                  aria-expanded={historyFor === row.votePubkey}
                  className="flex w-full items-center justify-between gap-2 px-2 py-1.5 text-left"
                >
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-foreground truncate">
                      #{index + 1} {row.name || shortenAddress(row.votePubkey)}
                    </div>
                    <div className="text-[0.62rem] muted-text">
                      {row.commission}% commission ·{" "}
                      {row.netApyPct !== null
                        ? `${formatNumber(row.netApyPct, 2)}% APY`
                        : "APY --"}{" "}
                      · {row.confidence}
                    </div>
                  </div>
                  <div className="text-sm font-bold text-gold tabular-nums">
                    {formatNumber(row.score, 1)}
                  </div>
                </button>
                {historyFor === row.votePubkey && (
                  <div className="px-2 pb-2">
                    {historyLoading ? (
                      <div className="text-[0.68rem] muted-text">
                        Loading history…
                      </div>
                    ) : !sortedHistory || sortedHistory.length < 2 ? (
                      <div className="text-[0.68rem] muted-text">
                        Not enough history yet — daily snapshots are
                        accumulating ({sortedHistory?.length ?? 0}{" "}
                        {(sortedHistory?.length ?? 0) === 1 ? "point" : "points"} so
                        far).
                      </div>
                    ) : (
                      <>
                        <svg
                          viewBox="0 0 100 32"
                          preserveAspectRatio="none"
                          className="w-full h-10 text-gold"
                          role="img"
                          aria-label="Validator score history"
                        >
                          <polyline
                            points={historyCoords
                              .map((p) => `${p.x},${p.y}`)
                              .join(" ")}
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="1.5"
                          />
                        </svg>
                        <div className="flex justify-between gap-2 text-[0.62rem] muted-text tabular-nums">
                          <span>
                            {formatDateDMY(sortedHistory[0].timestamp)} ·{" "}
                            {formatNumber(sortedHistory[0].score, 1)}
                          </span>
                          {historyDomain && (
                            <span>
                              range {formatNumber(historyDomain.min, 1)}–
                              {formatNumber(historyDomain.max, 1)}
                            </span>
                          )}
                          <span>
                            {formatDateDMY(
                              sortedHistory[sortedHistory.length - 1].timestamp
                            )}{" "}
                            ·{" "}
                            {formatNumber(
                              sortedHistory[sortedHistory.length - 1].score,
                              1
                            )}
                          </span>
                        </div>
                      </>
                    )}
                    {!historyLoading && historyPremiumRequired && (
                      <div className="text-[0.62rem] text-amber-200/80">
                        Showing last {historyServedDays ?? 7} days — Pro
                        unlocks 90 days.
                      </div>
                    )}
                  </div>
                )}
              </div>
            ))}
          </div>
          <div className="text-[0.62rem] muted-text">
            {premiumRequired
              ? `Showing top ${rows.length} of ${analysed ?? "many"} analysed — unlock Pro for the full list.`
              : `Full ranked list · ${analysed ?? rows.length} validators analysed.`}
          </div>
        </div>
      )}
    </div>
  );
}
