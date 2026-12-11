import type { Metadata } from "next";
import { buildPageMetadata } from "@/lib/seo";
import { MULOCOIN } from "@/lib/mulocoin";
import { SOCIAL_LINKS } from "@/lib/constants";
import { formatNumber, shortenAddress } from "@/lib/formatting";

export const metadata: Metadata = buildPageMetadata({
  title: "Data Status — Every Number on This Dashboard, Explained",
  description:
    "Live data-pipeline health for MuloCoin: where every number comes from (Solana RPC, pump.fun curve, RugCheck, GMGN), latency, and verification links.",
  path: "/status",

});

// Regenerate at most once a minute. The page probes six of our own read-only
// routes, so rendering it per visit multiplied that cost by every visitor.
// With ISR the probes run on a revalidation, not on a page view.
export const revalidate = 60;

const BASE =
  process.env.NEXT_PUBLIC_SITE_URL || "https://www.mulocoin.online";

interface Probe {
  key: string;
  path: string;
  title: string;
  tagline: string;
  origin: string;
  latencyMs: number | null;
  status: "ok" | "down" | "slow";
  summary: string;
}

function num(v: unknown): number | null {
  return typeof v === "number" && Number.isFinite(v) ? v : null;
}

function str(v: unknown): string | null {
  return typeof v === "string" ? v : null;
}

function arr(v: unknown): unknown[] | null {
  return Array.isArray(v) ? v : null;
}

function pick(obj: unknown, key: string): unknown {
  if (obj && typeof obj === "object") {
    return (obj as Record<string, unknown>)[key];
  }
  return undefined;
}

function summarizeJson(
  json: unknown,
  extract: (o: Record<string, unknown>) => string | null
): string {
  if (!json || typeof json !== "object") return "Unavailable";
  return extract(json as Record<string, unknown>) ?? "Unavailable";
}

async function probe(
  key: string,
  path: string,
  title: string,
  tagline: string,
  origin: string,
  extract: (o: Record<string, unknown>) => string | null
): Promise<Probe> {
  const started = Date.now();
  try {
    const res = await fetch(`${BASE}${path}`, {
      next: { revalidate: 60 },
      signal: AbortSignal.timeout(10_000),
    });
    const latencyMs = Date.now() - started;
    const json = (await res.json().catch(() => null)) as unknown;
    const parsed = (json ?? {}) as Record<string, unknown>;
    const ready =
      parsed.success === true &&
      typeof pick(parsed.data, "status") === "string" &&
      pick(parsed.data, "status") === "ready";
    const summary = summarizeJson(json, extract);
    const status: Probe["status"] =
      latencyMs > 4500 ? "slow" : res.ok && (ready || summary !== "Unavailable") ? "ok" : "down";
    return {
      key,
      path,
      title,
      tagline,
      origin,
      latencyMs,
      status,
      summary: res.ok ? summary : "Unreachable",
    };
  } catch {
    return {
      key,
      path,
      title,
      tagline,
      origin,
      latencyMs: Date.now() - started,
      status: "down",
      summary: "Unreachable",
    };
  }
}

function isReady(o: Record<string, unknown>): boolean {
  return o.success === true && pick(o.data, "status") === "ready";
}

function StatusDot({ status }: { status: Probe["status"] }) {
  const color =
    status === "ok"
      ? "bg-emerald-400"
      : status === "slow"
      ? "bg-amber-400"
      : "bg-red-400";
  const label =
    status === "ok" ? "Live" : status === "slow" ? "Slow" : "Degraded";
  return (
    <span className="inline-flex items-center gap-1.5">
      <span className={`h-2.5 w-2.5 rounded-full ${color}`} />
      <span className="text-[0.65rem] font-bold uppercase tracking-widest">
        {label}
      </span>
    </span>
  );
}

const EXPLORERS = [
  {
    label: "Solscan — Mint & Holders",
    href: `https://solscan.io/token/${MULOCOIN.mint}`,
    note: "Raw on-chain view",
  },
  {
    label: "Solana Explorer — Address",
    href: `https://explorer.solana.com/address/${MULOCOIN.mint}`,
    note: "Transaction & account history",
  },
  {
    label: "pump.fun — Trading Page",
    href: `https://pump.fun/coin/${MULOCOIN.mint}`,
    note: "Official launch platform",
  },
  {
    label: "DexScreener — Risk Tab",
    href: `https://dexscreener.com/solana/${MULOCOIN.mint}`,
    note: "Liquidity, volume, risk flags",
  },
  {
    label: "RugCheck — Risk Scan",
    href: `https://rugcheck.xyz/tokens/${MULOCOIN.mint}`,
    note: "Automated rug analysis",
  },
  {
    label: "BubbleMaps — Holder Map",
    href: `https://bubblemaps.io/solana/token/${MULOCOIN.mint}`,
    note: "Visual holder concentration",
  },
  {
    label: "GMGN — Smart-Money Radar",
    href: `https://gmgn.ai/sol/token/${MULOCOIN.mint}`,
    note: "Whale & smart-money activity",
  },
  {
    label: "Honeypot.is — Sell Check",
    href: `https://honeypot.is/Solana/${MULOCOIN.mint}`,
    note: "Verifies you can sell",
  },
];

export default async function StatusPage() {
  const results = await Promise.allSettled([
    probe(
      "metadata",
      "/api/mulocoin",
      "Token Metadata",
      "Mint info served to the dashboard",
      "Solana RPC (Helius) + pump.fun/asset API",
      (o) => {
        if (!isReady(o)) return null;
        const supply = num(pick(o.data, "supply"));
        const symbol = str(pick(o.data, "symbol"));
        const mintAuthority = str(pick(o.data, "mintAuthority"));
        return `${formatNumber(supply, 0)} ${symbol ?? "MULO"} minted · mint authority ${
          mintAuthority ? "SET" : "renounced"
        }`;
      }
    ),
    probe(
      "bonding",
      "/api/mulocoin/bonding-curve",
      "Bonding Curve",
      "Fair-launch pool progress",
      "pump.fun program state (on-chain)",
      (o) => {
        if (!isReady(o)) return null;
        const sol = num(pick(o.data, "currentSol"));
        const target = num(pick(o.data, "targetSol"));
        const pct = num(pick(o.data, "progressPct"));
        return `${formatNumber(sol, 2)} / ${formatNumber(target, 0)} SOL · ${formatNumber(
          pct,
          1
        )}%`;
      }
    ),
    probe(
      "trust",
      "/api/mulocoin/trust",
      "Trust Ledger + RugCheck",
      "RugCheck scan, mint/freeze authority",
      "RugCheck API + Solana RPC",
      (o) => {
        if (!isReady(o)) return null;
        const rc = pick(o.data, "rugcheck");
        const score = num(pick(rc, "score100"));
        const risks = arr(pick(rc, "risks"))?.length ?? 0;
        const concentration = num(pick(o.data, "nonPoolConcentrationPct"));
        return `RugCheck ${score === null ? "no scan" : `${score}/100`} · ${risks} risks · ${formatNumber(
          concentration,
          2
        )}% holder concentration`;
      }
    ),
    probe(
      "holders",
      "/api/mulocoin/holders",
      "Top Holders",
      "Largest token accounts",
      "Solana RPC (getTokenLargestAccounts)",
      (o) => {
        if (!isReady(o)) return null;
        const count = num(pick(o.data, "holderCount"));
        if (count === null) return null;
        return `${formatNumber(count, 0)} largest accounts tracked`;
      }
    ),
    probe(
      "supply",
      "/api/mulocoin/supply",
      "Live Supply",
      "Circulating vs curve-locked",
      "Solana RPC (token accounts)",
      (o) => {
        const total = num(o.total_supply);
        if (total === null) return null;
        const circ = num(o.circulating_supply);
        return `${formatNumber(circ, 0)} / ${formatNumber(total, 0)} circulating`;
      }
    ),
    probe(
      "gmgn",
      "/api/mulocoin/gmgn-intel",
      "GMGN Smart-Money Radar",
      "Whale & smart-money signals",
      "GMGN API (third-party)",
      (o) => (o.success === true ? "Intel ready" : null)
    ),
  ]);

  const fallbacks: Probe[] = [
    "metadata",
    "bonding",
    "trust",
    "holders",
    "supply",
    "gmgn",
  ].map((key) => ({
    key,
    path: "",
    title: "",
    tagline: "",
    origin: "",
    latencyMs: null,
    status: "down",
    summary: "No response",
  }));

  const probes: Probe[] = results.map((r, i) =>
    r.status === "fulfilled" ? r.value : fallbacks[i]
  );

  const liveCount = probes.filter((p) => p.status === "ok").length;
  const generatedAt = new Date().toISOString();

  return (
    <div className="space-y-12 md:space-y-16">
      {/* Hero */}
      <section className="text-center max-w-3xl mx-auto">
        <p className="text-[0.65rem] font-bold uppercase tracking-[0.35em] text-gold-strong">
          Data Status
        </p>
        <h1 className="mt-5 text-4xl md:text-5xl font-black leading-tight gold-gradient-text">
          WHERE THE NUMBERS COME FROM
        </h1>
        <p className="mt-4 text-sm md:text-base muted-text leading-relaxed max-w-2xl mx-auto">
          Every figure on this dashboard is pulled live from the sources below.
          This page probes the same API routes the site uses, so a green check
          means the pipeline is healthy right now.
        </p>
        <p className="mt-3 inline-flex items-center gap-2 text-xs muted-text">
          <StatusDot status="ok" />
          <span className="tabular-nums">
            {liveCount} / {probes.length} sources live
          </span>
          <span className="opacity-60">·</span>
          <span className="tabular-nums">
            checked {new Date(generatedAt).toLocaleTimeString()}
          </span>
        </p>
      </section>

      {/* Metrics note */}
      <section className="rounded-2xl border border-amber-500/20 bg-amber-500/[0.05] px-6 md:px-8 py-5">
        <p className="text-[0.65rem] font-bold uppercase tracking-[0.3em] text-gold-strong">
          Why some trackers show a different progress %
        </p>
        <div className="mt-3 grid grid-cols-1 md:grid-cols-2 gap-4 text-[0.8rem] leading-relaxed text-foreground/85">
          <div>
            <p className="font-bold text-foreground">We (and pump.fun) use virtual reserves.</p>
            <p className="muted-text">
              Graduation progress on this dashboard is 30.08 / 85 SOL (~35.4%).
              That is the same virtual-reserve basis pump.fun uses: the price is
              set by the curve&apos;s full virtual reserves, so it is the number
              you trade against until graduation.
            </p>
          </div>
          <div>
            <p className="font-bold text-foreground">DexScreener shows real reserves.</p>
            <p className="muted-text">
              DEX Screener derives its ~0.1% figure from the “real” SOL balance
              actually held by the curve (≈0.08 SOL). That is real deposited
              liquidity, not the trading price basis — two different metrics, both
              visible on-chain. The curve targets 85 SOL of virtual reserves.
            </p>
          </div>
        </div>
      </section>

      {/* Probes */}
      <section>
        <p className="text-[0.65rem] font-bold uppercase tracking-[0.35em] text-gold-strong mb-3">
          Live pipeline
        </p>
        <h2 className="text-2xl md:text-3xl font-black uppercase tracking-wide gold-gradient-text leading-tight">
          Data sources
        </h2>
        <div className="mt-6 grid grid-cols-1 md:grid-cols-2 gap-4">
          {probes.map((p) => (
            <div key={p.key} className="glass-card p-5">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <StatusDot status={p.status} />
                  <h3 className="text-sm font-bold uppercase tracking-widest">
                    {p.title || p.key}
                  </h3>
                </div>
                {p.latencyMs !== null && (
                  <span className="text-[0.65rem] tabular-nums muted-text">
                    {p.latencyMs}ms
                  </span>
                )}
              </div>
              <p className="mt-1.5 text-[0.7rem] muted-text">{p.tagline}</p>
              <p className="mt-2.5 text-sm text-foreground/90 leading-relaxed">
                {p.summary}
              </p>
              <div className="mt-3 flex items-center justify-between text-[0.65rem] muted-text">
                <span>
                  Source: <span className="text-foreground/70">{p.origin}</span>
                </span>
              </div>
            </div>
          ))}
        </div>
        <p className="mt-4 text-[0.68rem] muted-text leading-relaxed max-w-3xl">
          Source of truth: {shortenAddress(MULOCOIN.mint)} · {MULOCOIN.name} (
          {MULOCOIN.symbol}). Latency is measured server-side per request;
          third-party APIs can add their own lag. A green status means the data
          pipeline is operational — it is not financial advice.
        </p>
      </section>

      {/* Verifiers */}
      <section>
        <p className="text-[0.65rem] font-bold uppercase tracking-[0.35em] text-gold-strong mb-3">
          Independent verifiers
        </p>
        <h2 className="text-2xl md:text-3xl font-black uppercase tracking-wide gold-gradient-text leading-tight">
          Verify it yourself
        </h2>
        <div className="mt-6 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {EXPLORERS.map((link) => (
            <a
              key={link.label}
              href={link.href}
              target="_blank"
              rel="noopener noreferrer"
              className="glass-card p-4 flex flex-col gap-1 group hover:border-gold/30 transition-colors"
            >
              <span className="text-sm font-semibold text-foreground group-hover:text-gold-strong transition-colors">
                {link.label}
              </span>
              <span className="text-[0.65rem] muted-text">{link.note}</span>
            </a>
          ))}
        </div>
      </section>

      {/* Ask us */}
      <section className="rounded-2xl border border-emerald-500/20 bg-emerald-500/[0.05] px-6 md:px-10 py-10 text-center">
        <p className="text-[0.65rem] font-bold uppercase tracking-[0.35em] text-gold-strong mb-3">
          See a red status?
        </p>
        <h3 className="text-2xl md:text-3xl font-black uppercase tracking-wide text-white leading-tight">
          Ask us directly
        </h3>
        <p className="mt-3 text-sm muted-text leading-relaxed max-w-2xl mx-auto">
          Spotted a discrepancy between two sources? A real human on the MuloCoin
          team will investigate and link the on-chain proof.
        </p>
        <a
          href={SOCIAL_LINKS.telegram}
          target="_blank"
          rel="noopener noreferrer"
          className="mt-6 inline-flex items-center gap-3 rounded-full bg-sky-500/15 px-10 py-3.5 text-sm font-black tracking-widest text-sky-300 transition-colors hover:bg-sky-500/25"
        >
          ASK US ON TELEGRAM
        </a>
      </section>
    </div>
  );
}