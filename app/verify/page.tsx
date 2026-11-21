import type { Metadata } from "next";
import { buildPageMetadata } from "@/lib/seo";
import { JsonLd } from "@/components/seo/JsonLd";
import Link from "next/link";
import { MULOCOIN, MULO_BONDING_CURVE, MULO_INTEGER_SUPPLY } from "@/lib/mulocoin";
import { SOCIAL_LINKS } from "@/lib/constants";
import { CopyButton } from "@/components/ui/CopyButton";
import { ShieldIcon, ExternalIcon } from "@/components/ui/icons";
import { TreasurySection } from "@/components/verify/TreasurySection";
import { buildTrustPack } from "@/services/trust/pack";
import { formatNumber, formatCompact } from "@/lib/formatting";

export const dynamic = "force-dynamic";

export const metadata: Metadata = buildPageMetadata({
  title: "MuloCoin Official Verification | Verify the MULO Token",
  description:
    "Official MuloCoin ($MULO) verification: contract address, channels and on-chain links. Verify the real MULO token on Solana before trading.",
  path: "/verify",
  keywords: [
    "MuloCoin official verification",
    "verify MULO token",
    "MULO contract address",
    "MuloCoin Solana",
  ],
});

const VERIFY_LINKS = [
  {
    label: "Solscan — mint account",
    href: `https://solscan.io/token/${MULOCOIN.mint}`,
    note: "Authorities, supply, holders, on-chain",
  },
  {
    label: "RugCheck — risk scan",
    href: `https://rugcheck.xyz/tokens/${MULOCOIN.mint}`,
    note: "Live 100/100 risk score",
  },
  {
    label: "GMGN — trade data",
    href: `https://gmgn.ai/sol/token/${MULOCOIN.mint}`,
    note: "Price, volume, holders",
  },
  {
    label: "DexScreener — price chart",
    href: `https://dexscreener.com/solana/${MULOCOIN.mint}`,
    note: "Live chart, volume and liquidity",
  },
  {
    label: "GeckoTerminal — MULO/SOL pool",
    href: `https://www.geckoterminal.com/solana/pools/${MULO_BONDING_CURVE}`,
    note: "Pool, reserves and holder count",
  },
  {
    label: "Photon — pool & security",
    href: `https://photon-sol.tinyastro.io/en/lp/${MULO_BONDING_CURVE}`,
    note: "Liquidity, authorities and holder spread",
  },
  {
    label: "Bubblemaps — holder map",
    href: `https://v2.bubblemaps.io/map?chain=solana&address=${MULOCOIN.mint}`,
    note: "Holder distribution and wallet links",
  },
];

const OFFICIAL_CHANNELS = [
  { label: "Website", value: "www.mulocoin.online", href: "/" },
  { label: "Twitter / X", value: "@MuloCoin", href: SOCIAL_LINKS.twitter },
  { label: "Telegram", value: "@MuloCoin", href: SOCIAL_LINKS.telegram },
  { label: "Discord", value: SOCIAL_LINKS.discord, href: SOCIAL_LINKS.discord },
];

const SCAM_PATTERNS = [
  {
    title: "A different contract address",
    body: "If anyone — including someone using the MuloCoin logo or name — tells you to buy MULO at a different contract, it is not us. There is exactly one mint.",
  },
  {
    title: "DMs asking you to 'verify' your wallet",
    body: "We will never DM first asking you to connect a wallet, approve a transaction, or send tokens to 'confirm' ownership.",
  },
  {
    title: "Anyone asking for your seed phrase",
    body: "No one ever needs your seed phrase. Not us, not Solana, not any exchange. Anyone asking is a scammer.",
  },
  {
    title: "'Official airdrops' from other tokens",
    body: "There are no official MULO airdrops outside the listed channels. The only way to buy is through the curve on the official mint.",
  },
  {
    title: "Urgent or guaranteed-profit pitches",
    body: "We never promise returns. A 'guaranteed 10x from the MuloCoin team' is impersonation by definition.",
  },
];

export default async function VerifyPage() {
  const trust = await buildTrustPack();

  const rows = [
    {
      label: "Mint address",
      value: MULOCOIN.mint,
      mono: true,
      href: `https://solscan.io/token/${MULOCOIN.mint}`,
    },
    {
      label: "Standard",
      value: "Solana Token-2022",
      href: `https://spl.solana.com/token-2022`,
    },
    {
      label: "Supply",
      value: formatCompact(Number(MULO_INTEGER_SUPPLY)),
      href: `https://solscan.io/token/${MULOCOIN.mint}`,
    },
    {
      label: "Decimals",
      value: String(MULOCOIN.decimals),
      href: `https://solscan.io/token/${MULOCOIN.mint}`,
    },
    {
      label: "Mint authority",
      value:
        trust.mintAuthority === null
          ? "Renounced (verified on-chain)"
          : `Set (${trust.mintAuthority})`,
      ok: trust.mintAuthority === null,
      href: `https://solscan.io/token/${MULOCOIN.mint}#authority`,
    },
    {
      label: "Freeze authority",
      value:
        trust.freezeAuthority === null
          ? "Unset / none (verified on-chain)"
          : `Set (${trust.freezeAuthority})`,
      ok: trust.freezeAuthority === null,
      href: `https://solscan.io/token/${MULOCOIN.mint}#authority`,
    },
  ];

  if (trust.rugcheck) {
    rows.push({
      label: "RugCheck score",
      value:
        trust.rugcheck.score100 !== null
          ? `${trust.rugcheck.score100}/100 · ${trust.rugcheck.risks.length} risks`
          : "No scan found yet",
      ok: trust.rugcheck.score100 !== null,
      href: trust.rugcheck.url,
    });
  }

  if (trust.nonPoolConcentrationPct !== null) {
    rows.push({
      label: "Non-pool concentration",
      value: `${formatNumber(trust.nonPoolConcentrationPct, 2)}% of supply outside the bonding pool`,
      href: `https://solscan.io/token/${MULOCOIN.mint}?txTab=Holders`,
    });
  }

  if (trust.creator) {
    rows.push({
      label: "Creator holding",
      value:
        trust.creator.holdingPct !== null
          ? `${formatNumber(trust.creator.holdingPct, 2)}% (${formatCompact(
              trust.creator.balanceMulo
            )} MULO)`
          : "Creator wallet tracked",
      href: `https://solscan.io/account/${trust.creator.wallet}`,
    });
  }

  return (
    <div className="space-y-12 md:space-y-16">
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "WebPage",
          name: "MuloCoin Official Verification | Verify the MULO Token",
          url: "https://www.mulocoin.online/verify",
          isPartOf: { "@type": "WebSite", name: "MuloCoin", url: "https://www.mulocoin.online/" },
        }}
        id="verify-webpage-jsonld"
      />
      {/* Hero */}
      <section className="text-center max-w-3xl mx-auto">
        <p className="text-[0.65rem] font-bold uppercase tracking-[0.35em] text-gold-strong">
          Official sources
        </p>
        <h1 className="mt-5 text-4xl md:text-5xl font-black leading-tight text-white">
          Verify it&apos;s really MuloCoin
        </h1>
        <p className="mt-4 text-sm md:text-base muted-text leading-relaxed max-w-2xl mx-auto">
          There is exactly one official MuloCoin contract and one set of
          channels. This page is the source of truth — if a link or person
          is not listed here, it is not us.
        </p>
      </section>

      {/* Official mint */}
      <section className="rounded-2xl border border-emerald-500/30 bg-emerald-500/[0.06] px-6 md:px-10 py-8 text-center">
        <p className="text-[0.65rem] font-bold uppercase tracking-[0.35em] text-emerald-400 mb-3">
          The one official mint
        </p>
        <div className="flex flex-col sm:flex-row items-center justify-center gap-3">
          <code className="rounded-xl border border-white/10 bg-black/40 px-4 py-2.5 font-mono text-xs md:text-sm text-emerald-300">
            {MULOCOIN.mint}
          </code>
          <CopyButton value={MULOCOIN.mint} label="Copy contract" />
        </div>
        <p className="mt-3 text-[0.68rem] muted-text max-w-xl mx-auto leading-relaxed">
          {MULOCOIN.name} ({MULOCOIN.symbol}) · Token-2022 · mint authority
          renounced · freeze authority unset. If the address doesn&apos;t match
          above, skip it.
        </p>
      </section>

      {/* Security certificate */}
      <section className="rounded-2xl border border-white/5 bg-white/[0.02] p-6 md:p-10">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
          <p className="text-[0.65rem] font-bold uppercase tracking-[0.3em] text-gold-strong">
            Security certificate
          </p>
          {trust.lastVerifiedAt && (
            <span className="text-[0.62rem] muted-text tabular-nums">
              Verified on-chain{" "}
              {new Date(trust.lastVerifiedAt).toLocaleTimeString()}
            </span>
          )}
        </div>
        <div className="mt-4 overflow-x-auto">
          <table className="w-full text-left text-sm">
            <tbody>
              {rows.map((row) => (
                <tr
                  key={row.label}
                  className="border-b border-white/5 last:border-0"
                >
                  <td className="py-2.5 pr-4 whitespace-nowrap text-[0.7rem] font-bold uppercase tracking-widest muted-text">
                    {row.label}
                  </td>
                  <td className="py-2.5 text-[0.82rem] text-foreground/90">
                    {row.ok === false ? (
                      <span className="text-amber-400">{row.value}</span>
                    ) : row.value}
                  </td>
                  <td className="py-2.5 pl-4 text-right">
                    <a
                      href={row.href}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-[0.65rem] font-bold text-gold hover:text-gold-strong transition-colors"
                    >
                      View <ExternalIcon className="h-3 w-3" />
                    </a>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-4 text-[0.68rem] muted-text leading-relaxed max-w-2xl">
          Every row is read live from Solana and linked to the source you can
          verify yourself. This is a snapshot, not a rating — check the raw
          account on Solscan before deciding anything.
        </p>
      </section>

{/* Treasury, live */}
      <TreasurySection />

      {/* Official channels */}
      <section>
        <p className="text-[0.65rem] font-bold uppercase tracking-[0.35em] text-gold-strong mb-3">
          Only these are us
        </p>
        <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {OFFICIAL_CHANNELS.map((ch) => (
            <a
              key={ch.label}
              href={ch.href}
              target={ch.href.startsWith("http") ? "_blank" : undefined}
              rel={ch.href.startsWith("http") ? "noopener noreferrer" : undefined}
              className="glass-card p-4 flex items-center gap-3 group hover:border-emerald-500/30 transition-colors"
            >
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-emerald-500/30 bg-emerald-500/10 text-emerald-400">
                <ShieldIcon className="h-4 w-4" />
              </span>
              <div className="min-w-0">
                <p className="text-sm font-bold text-foreground">{ch.label}</p>
                <p className="truncate text-xs text-emerald-400 font-mono">
                  {ch.value}
                </p>
              </div>
            </a>
          ))}
        </div>
        <p className="mt-3 text-[0.65rem] muted-text">
          Same handle on a different domain (e.g. mulocoin.io or a marketplace
          profile) is impersonation, not us.
        </p>
      </section>

      {/* How scammers operate */}
      <section>
        <p className="text-[0.65rem] font-bold uppercase tracking-[0.35em] text-gold-strong mb-3">
          How impersonators operate
        </p>
        <div className="mt-4 space-y-3">
          {SCAM_PATTERNS.map((s) => (
            <div key={s.title} className="glass-card p-5">
              <h3 className="text-sm font-bold text-foreground">⚠ {s.title}</h3>
              <p className="mt-1.5 text-[0.8rem] muted-text leading-relaxed">
                {s.body}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* Verify yourself */}
      <section>
        <p className="text-[0.65rem] font-bold uppercase tracking-[0.35em] text-gold-strong mb-3">
          Check the contract yourself
        </p>
        <div className="mt-4 grid grid-cols-1 sm:grid-cols-3 gap-3">
          {VERIFY_LINKS.map((link) => (
            <a
              key={link.label}
              href={link.href}
              target="_blank"
              rel="noopener noreferrer"
              className="glass-card p-4 flex flex-col gap-1 group hover:border-gold/30 transition-colors"
            >
              <span className="inline-flex items-center gap-1 text-sm font-bold text-foreground group-hover:text-gold-strong transition-colors">
                {link.label} <ExternalIcon className="h-3.5 w-3.5" />
              </span>
              <span className="text-[0.68rem] muted-text">{link.note}</span>
            </a>
          ))}
        </div>
        <p className="mt-4 text-[0.75rem] muted-text leading-relaxed">
          These are independent tools, not endorsements, audits or paid listings.
          They use different scoring methods, so a high score in one does not mean
          the same in another — read the raw figures rather than a single number.
          Every link above is the canonical URL for this mint or pool, with no
          referral or tracking parameters.
        </p>
        <ol className="mt-3 space-y-1 text-[0.75rem] muted-text leading-relaxed">
          <li>1. Copy the mint above and confirm it matches on Solscan, then check mint and freeze authority are disabled.</li>
          <li>2. Check RugCheck and Photon/GeckoTerminal for liquidity, LP lock and holder concentration.</li>
          <li>3. Open Bubblemaps to see whether large holders are connected, and compare with the on-chain data.</li>
        </ol>
      </section>

      {/* Report */}
      <section className="rounded-2xl border border-white/5 bg-white/[0.02] px-6 md:px-10 py-8 text-center">
        <p className="text-[0.65rem] font-bold uppercase tracking-[0.35em] text-gold-strong mb-3">
          Spotted a fake?
        </p>
        <p className="text-sm muted-text leading-relaxed max-w-2xl mx-auto">
          Report impersonators and we&apos;ll mark them on our channels so the
          community knows. The safest report route is our official Telegram or
          Discord.
        </p>
        <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
          <Link href="/contact" className="btn btn-gold px-7 py-3 text-xs font-black tracking-[0.25em]">
            REPORT A FAKE
          </Link>
        </div>
      </section>
    </div>
  );
}