import type { Metadata } from "next";
import Link from "next/link";
import { SOCIAL_LINKS } from "@/lib/constants";
import { MULOCOIN } from "@/lib/mulocoin";
import { WhatsAppIcon } from "@/components/ui/icons";

export const metadata: Metadata = {
  title: "Contact MuloCoin — Real Humans, No Bots",
  description:
    "Talk to a real person on the MuloCoin ($MULO) team: WhatsApp quick questions, Telegram community, Discord — plus the fastest way to verify anything on-chain yourself.",
};

const WHATSAPP = "https://wa.me/27712836773";

const WHATSAPP_PRESETS = [
  {
    label: "How do I buy $MULO?",
    text: "Hi MuloCoin team — how do I buy $MULO? I'd like a quick walkthrough.",
  },
  {
    label: "Is this really not a rug?",
    text: "Hi MuloCoin team — I'm verifying $MULO for a rug. Can you point me to the on-chain proof?",
  },
  {
    label: "Help me read my trust receipt",
    text: "Hi MuloCoin team — I need help reading one of the checks on my trust receipt.",
  },
  {
    label: "Something else",
    text: "Hi MuloCoin team — I have a question about $MULO.",
  },
  {
    label: "Notify me when $MULO graduates",
    text: "Hi MuloCoin team — add me to launch alerts so I get notified when $MULO graduates and the curve migrates to a public pool.",
  },
];

const FAQS = [
  {
    q: "How do I buy $MULO?",
    a: "Head to the trade page, connect a Solana wallet, and swap SOL for MULO on the bonding curve. No presale, no team allocation — everyone buys the same way.",
    href: "/trade",
    label: "Go to Trade",
  },
  {
    q: "How do I verify this isn't a rug?",
    a: "Run the five checks in our guide — mint authority, freeze authority, holder spread, third-party risk scan, and liquidity. Every check links to its live on-chain source.",
    href: "/rug-check",
    label: "Open the Rug Check guide",
  },
  {
    q: "Where is my trust receipt?",
    a: "We generate a live, screenshot-ready trust receipt in real time — one snapshot of every check, ready to share.",
    href: "/trust-receipt",
    label: "Get your Trust Receipt",
  },
  {
    q: "Is every number on the site live?",
    a: "Yes — price, curve progress, holders, supply and risk scores are pulled live from Solana RPC, pump.fun, RugCheck and GMGN. You can watch each source's health on our status page.",
    href: "/status",
    label: "View the Data Status page",
  },
];

export default function ContactPage() {
  return (
    <div className="space-y-12 md:space-y-16">
      {/* Hero */}
      <section className="text-center max-w-3xl mx-auto">
        <p className="text-[0.65rem] font-bold uppercase tracking-[0.35em] text-gold-strong">
          Contact
        </p>
        <h1 className="mt-5 text-4xl md:text-5xl font-black leading-tight text-white">
          Talk to a real human
        </h1>
        <p className="mt-4 text-sm md:text-base muted-text leading-relaxed max-w-2xl mx-auto">
          No ticket bots, no paywalled support. Why not trust, not{" "}
          <span className="text-foreground/80">just</span> links — a person on
          the MuloCoin team will point you at the on-chain source for any
          answer.
        </p>
      </section>

      {/* Verified sources */}
      <section className="rounded-2xl border border-emerald-500/30 bg-emerald-500/[0.06] px-6 md:px-10 py-7">
        <div className="flex flex-col md:flex-row md:items-center gap-4 justify-between">
          <div>
            <p className="text-[0.65rem] font-bold uppercase tracking-[0.35em] text-emerald-400 mb-1.5">
              Verified — only these are MuloCoin
            </p>
            <p className="text-xs muted-text leading-relaxed max-w-2xl">
              One official mint, one community. Anyone DMing you from another
              address, domain or handle is impersonating us.
            </p>
          </div>
          <Link
            href="/verify"
            className="inline-flex shrink-0 items-center gap-2 rounded-full border border-emerald-500/40 px-6 py-2.5 text-[0.7rem] font-black tracking-widest text-emerald-400 transition-colors hover:bg-emerald-500/10"
          >
            OFFICIAL MINT: {MULOCOIN.mint.slice(0, 6)}…{MULOCOIN.mint.slice(-4)}
          </Link>
        </div>
      </section>

      {/* Channels */}
      <section className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* WhatsApp */}
        <div className="glass-card p-6 flex flex-col">
          <div className="flex items-center gap-3">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#25D366] text-white">
              <WhatsAppIcon className="h-6 w-6" />
            </span>
            <div>
              <h3 className="text-sm font-bold text-foreground">WhatsApp</h3>
              <p className="text-[0.68rem] muted-text">
                Fastest — typically replies in minutes
              </p>
            </div>
          </div>
          <p className="mt-3 text-[0.8rem] text-foreground/75 leading-relaxed">
            One tap opens a chat pre-filled with your question. Pick one or
            type anything.
          </p>
          <div className="mt-4 space-y-1.5">
            {WHATSAPP_PRESETS.map((preset) => (
              <a
                key={preset.label}
                href={`${WHATSAPP}?text=${encodeURIComponent(preset.text)}`}
                target="_blank"
                rel="noopener noreferrer"
                className="block rounded-xl border border-white/5 bg-white/[0.03] px-3.5 py-2.5 text-[0.78rem] text-foreground/85 transition-colors hover:border-emerald-500/30 hover:text-white"
              >
                {preset.label}
              </a>
            ))}
          </div>
          <a
            href={WHATSAPP}
            target="_blank"
            rel="noopener noreferrer"
            className="mt-5 inline-flex items-center justify-center gap-2.5 rounded-full bg-[#25D366] px-6 py-3 text-xs font-black tracking-widest text-white shadow-lg shadow-emerald-900/40 transition-colors hover:bg-[#1ebe5b]"
          >
            <WhatsAppIcon className="h-4 w-4" />
            OPEN WHATSAPP CHAT
          </a>
        </div>

        {/* Telegram */}
        <div className="glass-card p-6 flex flex-col">
          <div className="flex items-center gap-3">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-sky-500/20 text-sky-300">
              <svg className="h-6 w-6" viewBox="0 0 24 24" fill="currentColor" aria-hidden>
                <path d="M21.94 4.35 18.9 19.1c-.23 1-.81 1.25-1.64.78l-4.53-3.34-2.18 2.1c-.24.24-.44.44-.9.44l.32-4.54 8.27-7.47c.36-.32-.08-.5-.56-.18L8.05 13.03l-4.4-1.38c-.96-.3-.98-.96.2-1.42L20.6 2.9c.8-.3 1.5.18 1.34 1.45Z" />
              </svg>
            </span>
            <div>
              <h3 className="text-sm font-bold text-foreground">Telegram</h3>
              <p className="text-[0.68rem] muted-text">
                Community chat · announcements
              </p>
            </div>
          </div>
          <p className="mt-3 text-[0.8rem] text-foreground/75 leading-relaxed">
            Join the community group. Questions get answered in the open so
            everyone can see the proof.
          </p>
          <div className="mt-4 flex-1 space-y-4" />
          <a
            href={SOCIAL_LINKS.telegram}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center justify-center gap-2 rounded-full bg-sky-500/15 px-6 py-3 text-xs font-black tracking-widest text-sky-300 transition-colors hover:bg-sky-500/25"
          >
            OPEN TELEGRAM GROUP
          </a>
        </div>

        {/* Discord */}
        <div className="glass-card p-6 flex flex-col">
          <div className="flex items-center gap-3">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-indigo-500/20 text-indigo-300">
              <svg className="h-6 w-6" viewBox="0 0 24 24" fill="currentColor" aria-hidden>
                <path d="M19.27 5.33A17.13 17.13 0 0 0 15.24 4l-.19.39a13.11 13.11 0 0 1 3.9 1.2 12 12 0 0 0-10.92 0 13.11 13.11 0 0 1 3.9-1.2L14.75 4a17.13 17.13 0 0 0-4.03 1.33C6.9 6.87 5.43 9.9 5 13a17 17 0 0 0 5.2 2.6l.7-1.1a9.5 9.5 0 0 1-2.2-1.1 11.4 11.4 0 0 0 6.6 0 9.5 9.5 0 0 1-2.2 1.1l.7 1.1a17 17 0 0 0 5.2-2.6c-.43-3.1-1.9-6.13-5.03-7.67Z" />
              </svg>
            </span>
            <div>
              <h3 className="text-sm font-bold text-foreground">Discord</h3>
              <p className="text-[0.68rem] muted-text">
                Long-form convos · deep dives
              </p>
            </div>
          </div>
          <p className="mt-3 text-[0.8rem] text-foreground/75 leading-relaxed">
            Slower but deeper. Good for wallet help and discussing the
            treasury, tokenomics and roadmap.
          </p>
          <div className="mt-4 flex-1 space-y-4" />
          <a
            href={SOCIAL_LINKS.discord}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center justify-center gap-2 rounded-full bg-indigo-500/15 px-6 py-3 text-xs font-black tracking-widest text-indigo-300 transition-colors hover:bg-indigo-500/25"
          >
            OPEN DISCORD SERVER
          </a>
        </div>
      </section>

      {/* FAQ */}
      <section>
        <p className="text-[0.65rem] font-bold uppercase tracking-[0.35em] text-gold-strong mb-3">
          Fastest answers
        </p>
        <h2 className="text-2xl md:text-3xl font-black uppercase tracking-wide gold-gradient-text leading-tight">
          Answered before you ask
        </h2>
        <div className="mt-6 grid grid-cols-1 md:grid-cols-2 gap-4">
          {FAQS.map((faq) => (
            <div key={faq.q} className="glass-card p-5">
              <h3 className="text-sm font-bold text-foreground">{faq.q}</h3>
              <p className="mt-2 text-[0.8rem] muted-text leading-relaxed">
                {faq.a}
              </p>
              <Link
                href={faq.href}
                className="mt-3 inline-flex text-xs font-semibold gold-text hover:text-gold-strong transition-colors"
              >
                {faq.label} →
              </Link>
            </div>
          ))}
        </div>
      </section>

      {/* Honesty note */}
      <section className="rounded-2xl border border-white/5 bg-white/[0.02] px-6 md:px-10 py-8">
        <p className="text-[0.65rem] font-bold uppercase tracking-[0.35em] text-gold-strong mb-3">
          Good to know
        </p>
        <ul className="list-disc pl-5 space-y-2 text-xs muted-text leading-relaxed max-w-4xl">
          <li>
            Replies are best-effort by real people — there are no paid support
            tiers, no priority training, ever.
          </li>
          <li>
            We do not take custody of your tokens and will never ask for your
            seed phrase anywhere, including WhatsApp or Telegram.
          </li>
          <li>
            Nothing we say is financial advice. Everything we claim should be
            verifiable on-chain — if it isn&apos;t, call us out on it.
          </li>
        </ul>
      </section>
    </div>
  );
}