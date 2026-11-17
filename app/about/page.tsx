import type { Metadata } from "next";
import Image from "next/image";
import { buildPageMetadata } from "@/lib/seo";
import { JsonLd } from "@/components/seo/JsonLd";
import Link from "next/link";
import { Reveal } from "@/components/about/Reveal";
import { GoldParticles } from "@/components/about/GoldParticles";
import { PromoVideoSection } from "@/components/dashboard/PromoVideoSection";
import { MULOCOIN } from "@/lib/mulocoin";

export const metadata: Metadata = buildPageMetadata({
  title: "About MuloCoin | Our Vision and Digital Community",
  description:
    "About MuloCoin ($MULO): our vision, community and digital gold positioning on Solana. Learn how MuloCoin is built, verified on-chain and community-driven.",
  path: "/about",
  keywords: [
    "About MuloCoin",
    "MuloCoin vision",
    "MULO community",
    "MuloCoin Solana",
  ],
});

const GOLD_VALUES = [
  "Rarity",
  "Prestige",
  "Strength",
  "Endurance",
  "Recognition",
  "Value",
];

const WHY_LIST = [
  "Web3",
  "Digital innovation",
  "Cryptocurrency",
  "Community",
  "Digital culture",
  "Future-focused technology",
];

const PILLARS = [
  {
    title: "Golden Vision",
    body: "The timeless symbolism of gold.",
  },
  {
    title: "Digital Innovation",
    body: "Technology built for the Web3 era.",
  },
  {
    title: "Community Power",
    body: "People connected by a shared digital identity.",
  },
  {
    title: "Solana Technology",
    body: "Fast blockchain infrastructure with low network costs.",
  },
];

function Eyebrow({ children }: { children: React.ReactNode }) {
  return (
    <p className="text-[0.65rem] font-bold uppercase tracking-[0.35em] text-gold-strong">
      {children}
    </p>
  );
}

function SectionTitle({ children }: { children: React.ReactNode }) {
  return (
    <h2 className="text-2xl md:text-4xl font-black uppercase tracking-wide gold-gradient-text leading-tight">
      {children}
    </h2>
  );
}

export default function AboutPage() {
  return (
    <div className="space-y-14 md:space-y-20">
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "WebPage",
          name: "About MuloCoin | Our Vision and Digital Community",
          url: "https://www.mulocoin.online/about",
          isPartOf: { "@type": "WebSite", name: "MuloCoin", url: "https://www.mulocoin.online/" },
        }}
        id="about-webpage-jsonld"
      />
      <Reveal>
        <section className="relative -mx-4 md:-mx-8 overflow-hidden">
          <div className="relative">
            <Image
              src="/branding/mulocoin-hero.jpg"
              alt="MuloCoin — Gold in the Digital Age"
              width={1500}
              height={500}
              priority
              sizes="100vw"
              className="h-48 md:h-64 w-full object-contain"
            />
            <div
              className="pointer-events-none absolute inset-0 bg-gradient-to-t from-background via-background/20 to-background/10"
              aria-hidden
            />
            <div
              className="pointer-events-none absolute inset-0 bg-gold/5 mix-blend-soft-light"
              aria-hidden
            />
          </div>

          <div className="relative px-4 md:px-8 pt-12 md:pt-16 pb-20 md:pb-24">
            <GoldParticles />
            <div className="gold-blob -top-20 left-1/4 h-80 w-80" aria-hidden />
            <div
              className="gold-blob top-40 right-0 h-96 w-96"
              style={{ animationDelay: "1.6s" }}
              aria-hidden
            />

            <div className="relative max-w-4xl">
              <Eyebrow>About MuloCoin</Eyebrow>
              <h1 className="mt-6 text-5xl md:text-7xl font-black leading-[0.95] gold-animated">
                DIGITAL INNOVATION.
                <br />
                GOLDEN VISION.
              </h1>
              <p className="mt-6 text-lg md:text-xl font-semibold text-foreground">
                MuloCoin — Gold in the Digital Age.
              </p>
              <p className="mt-4 max-w-2xl text-sm md:text-base muted-text leading-relaxed">
                A next-generation digital token built on the Solana blockchain,
                inspired by the rarity, prestige, and timeless symbolism of gold —
                reimagined for the Web3 era. Culture, technology, community, and
                opportunity meet here.
              </p>

              <div className="mt-8 flex flex-wrap gap-2">
                {[
                  "Digital Token",
                  "Gold-Inspired Brand",
                  "Built on Solana",
                  "Community-Driven",
                ].map((chip) => (
                  <span
                    key={chip}
                    className="px-3 py-1.5 rounded-full border border-gold/30 bg-[rgba(212,175,55,0.16)] text-[0.68rem] font-bold uppercase tracking-widest text-gold-strong"
                  >
                    {chip}
                  </span>
                ))}
              </div>
            </div>

          <div
            className="hidden lg:block absolute right-8 top-1/2 -translate-y-1/2 gold-ring floaty h-72 w-72 rounded-full"
            aria-hidden
          >
            <div className="absolute inset-6 rounded-full border border-gold/25" />
            <div className="absolute inset-14 rounded-full bg-gold/10 blur-md" />
          </div>
          </div>
        </section>
      </Reveal>

      <PromoVideoSection />

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-10 lg:gap-16 items-center">
        <Reveal>
          <div>
            <Eyebrow>About MuloCoin</Eyebrow>
            <SectionTitle>MuloCoin</SectionTitle>
            <div className="mt-6 space-y-4 text-sm md:text-base muted-text leading-relaxed">
              <p>
                MuloCoin is a next-generation digital token built on the Solana
                blockchain, designed for a community that believes crypto should
                be bold, memorable, and built to stand out.
              </p>
              <p>
                Inspired by the rarity, prestige, and timeless symbolism of gold,
                MuloCoin brings that identity into the digital world through a
                distinctive futuristic brand.
              </p>
              <p>
                MuloCoin is more than a token — it is a recognizable digital
                identity where{" "}
                <span className="text-gold-strong font-semibold">
                  culture, technology, community, and opportunity
                </span>{" "}
                meet.
              </p>
              <p className="font-bold uppercase tracking-widest text-foreground text-xs">
                Fast. Digital. Community-driven.
              </p>
            </div>
          </div>
        </Reveal>

        <Reveal style={{ transitionDelay: "120ms" }}>
          <div className="glass-card p-8 md:p-10">
            <Eyebrow>Brand Statement</Eyebrow>
            <p className="mt-4 text-2xl md:text-3xl font-black tracking-wide gold-gradient-text leading-snug">
              DIGITAL INNOVATION.
              <br />
              GOLDEN VISION.
            </p>
            <div className="hairline-gold my-6" />
            <p className="text-sm muted-text leading-relaxed">
              Digital Innovation. Golden Vision. — MuloCoin is the digital
              expression of something precious, bold, recognizable, and
              unforgettable.
            </p>
          </div>
        </Reveal>
      </div>

      <Reveal>
        <section className="relative overflow-hidden rounded-3xl border border-white/5 bg-white/[0.02] px-6 md:px-10 py-12 md:py-16">
          <div className="gold-blob -right-24 -top-24 h-72 w-72" aria-hidden />
          <div className="relative">
            <Eyebrow>Digital Innovation. Golden Vision.</Eyebrow>
            <SectionTitle>The Gold Narrative</SectionTitle>
            <div className="mt-6 space-y-4 text-sm md:text-base muted-text leading-relaxed max-w-3xl">
              <p>
                MuloCoin brings the timeless symbolism of gold into the digital
                age. It represents a futuristic vision of digital value,
                identity, culture, and community.
              </p>
              <p>
                MuloCoin is designed for people who want to participate in
                something bold, distinctive, and memorable within the evolving
                crypto landscape.
              </p>
            </div>
          </div>
        </section>
      </Reveal>

      <Reveal>
        <section>
          <Eyebrow>Gold in the Digital Age</Eyebrow>
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-10 lg:gap-16 mt-6">
            <div className="space-y-4 text-sm md:text-base muted-text leading-relaxed">
              <p>
                Gold has represented rarity, prestige, and enduring value for
                generations. MuloCoin takes inspiration from that legacy and
                reimagines it for a digital generation.
              </p>
              <p>
                Instead of physical gold, MuloCoin expresses the reason and
                identity of gold through a{" "}
                <span className="text-foreground font-semibold">digital asset</span>{" "}
                built for the modern Web3 environment. It is a digital expression
                of something precious, bold, recognizable, and unforgettable.
              </p>
              <p className="font-bold uppercase tracking-widest text-gold-strong text-xs">
                From the symbolism of gold to the possibilities of Web3.
              </p>
            </div>

            <div className="glass-card p-8">
              <h3 className="text-sm font-bold uppercase tracking-widest text-foreground mb-6">
                Why Gold Matters Today
              </h3>
              <div className="grid grid-cols-2 gap-4">
                {GOLD_VALUES.map((value) => (
                  <div key={value}>
                    <div className="hairline-gold mb-3" />
                    <p className="text-sm md:text-base font-bold text-gold-strong tracking-wide">
                      {value}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>
      </Reveal>

      <Reveal>
        <section className="relative -mx-4 md:-mx-8 overflow-hidden px-4 md:px-8 py-16 md:py-24">
          <GoldParticles density={0.6} />
          <div className="relative grid grid-cols-1 lg:grid-cols-2 gap-10 lg:gap-16 items-center">
            <div>
              <Eyebrow>Community Power. Fast Technology.</Eyebrow>
              <SectionTitle>Built on Solana</SectionTitle>
              <div className="mt-6 space-y-4 text-sm md:text-base muted-text leading-relaxed">
                <p>
                  MuloCoin is built on{" "}
                  <span className="text-foreground font-semibold">Solana</span>, a
                  high-performance blockchain designed for fast transactions and
                  low network costs.
                </p>
                <p>
                  But technology is only part of the MuloCoin vision. The real
                  strength of a digital ecosystem comes from the people who
                  participate in it.
                </p>
                <p>
                  MuloCoin is designed around a community-driven vision, bringing
                  together people interested in cryptocurrency, digital culture,
                  technology, and the future of Web3.
                </p>
              </div>
            </div>

            <div className="glass-card p-8 md:p-10">
              <h3 className="text-sm font-bold uppercase tracking-widest text-foreground mb-6">
                Why Community Matters
              </h3>
              <p className="text-sm muted-text leading-relaxed mb-6">
                A token can be created with technology. A community gives it
                identity.
              </p>
              <div className="flex items-center justify-center rounded-2xl border border-gold/25 bg-[rgba(212,175,55,0.14)] px-4 py-5">
                <p className="text-sm font-bold uppercase tracking-widest text-gold-strong text-center">
                  Culture + Technology + Community = MuloCoin
                </p>
              </div>
              <p className="mt-6 text-sm muted-text leading-relaxed">
                Holders are part of a growing digital community built around a
                distinctive identity.
              </p>
            </div>
          </div>
        </section>
      </Reveal>

      <Reveal>
        <section>
          <Eyebrow>Why MuloCoin?</Eyebrow>
          <SectionTitle>A Digital Identity for a New Generation</SectionTitle>
          <div className="mt-6 max-w-3xl space-y-4 text-sm md:text-base muted-text leading-relaxed">
            <p>
              MuloCoin is designed for people who want to participate in a
              distinctive digital ecosystem built for the future.
            </p>
            <p>
              It provides access to a digital asset and a community centered
              around:
            </p>
          </div>

          <div className="mt-8 grid grid-cols-2 md:grid-cols-3 gap-3">
            {WHY_LIST.map((item) => (
              <div
                key={item}
                className="rounded-2xl border border-white/5 bg-white/[0.02] px-4 py-3.5 text-sm font-semibold text-foreground"
              >
                {item}
              </div>
            ))}
          </div>

          <p className="text-sm md:text-base muted-text leading-relaxed max-w-3xl">
              MuloCoin is not about simply following yesterday&apos;s trends. It is
              about exploring what comes next.
            </p>
        </section>
      </Reveal>

      <Reveal>
        <section>
          <Eyebrow>The Four Pillars</Eyebrow>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mt-6">
            {PILLARS.map((pillar) => (
              <div
                key={pillar.title}
                className="glass-card p-6 flex flex-col gap-3"
              >
                <div className="hairline-gold" />
                <h4 className="text-sm font-black uppercase tracking-widest gold-gradient-text">
                  {pillar.title}
                </h4>
                <p className="text-sm muted-text leading-relaxed">
                  {pillar.body}
                </p>
              </div>
            ))}
          </div>
        </section>
      </Reveal>

      <Reveal>
        <section>
          <Eyebrow>The Future You Can Own</Eyebrow>
          <SectionTitle>Part of What Comes Next</SectionTitle>
          <div className="mt-6 max-w-3xl space-y-4 text-sm md:text-base muted-text leading-relaxed">
            <p>
              MuloCoin is built around a vision of tomorrow&apos;s crypto world —
              where Web3, culture, community, and digital innovation increasingly
              converge. Holding MULO represents participation in that digital
              ecosystem.
            </p>
            <p>
              The future of cryptocurrency will not be defined only by
              technology. It will also be shaped by identity, culture,
              community, and the ideas people choose to build together. MuloCoin
              is designed to be part of that future.
            </p>
          </div>

          <div className="mt-8 rounded-2xl border border-gold/25 bg-[rgba(212,175,55,0.14)] px-6 md:px-10 py-8 text-center">
            <p className="text-sm md:text-base font-bold uppercase tracking-widest text-foreground">
              Don&apos;t just watch the digital future unfold.
            </p>
            <p className="mt-2 text-xl md:text-2xl font-black tracking-wide gold-gradient-text">
              Be part of it.
            </p>
          </div>
        </section>
      </Reveal>

      <Reveal>
        <section className="rounded-2xl border border-white/5 bg-white/[0.02] px-6 md:px-10 py-8">
          <Eyebrow>Brand Positioning</Eyebrow>
          <p className="mt-4 text-sm muted-text leading-relaxed max-w-4xl">
            MuloCoin is a <span className="text-foreground font-semibold">digital token</span>{" "}
            inspired by the symbolism and prestige of gold. The gold concept is
            brand identity and inspiration — not a claim that the token
            represents physical gold. MuloCoin is not backed by physical gold,
            cannot be redeemed for gold, and makes no guarantee of value,
            appreciation, profit, or store-of-value safety. Digital assets carry
            risk; never invest more than you can afford to lose.
          </p>
        </section>
      </Reveal>

      <Reveal>
        <section className="relative -mx-4 md:-mx-8 overflow-hidden px-4 md:px-8 py-20 md:py-28 text-center">
          <GoldParticles />
          <div className="gold-blob left-1/3 top-0 h-80 w-80" aria-hidden />
          <div className="relative mx-auto max-w-3xl">
            <div className="hairline-gold mx-auto mb-10 max-w-xs" />
            <Eyebrow>The MuloCoin Vision</Eyebrow>
            <h2 className="mt-5 text-4xl md:text-6xl font-black leading-tight gold-animated">
              ENTER THE DIGITAL
              <br />
              GOLD ERA
            </h2>
            <p className="mt-6 text-sm md:text-base muted-text leading-relaxed max-w-xl mx-auto">
              Discover MuloCoin. Explore the ecosystem. Connect your wallet.
              Trade MULO.
            </p>

            <div className="mt-10 flex flex-col sm:flex-row items-center justify-center gap-4">
              <Link
                href="/trade"
                className="btn btn-gold px-10 py-3.5 text-xs font-black tracking-[0.25em]"
              >
                TRADE MULO
              </Link>
              <Link
                href="/"
                className="btn btn-ghost px-10 py-3.5 text-xs font-black tracking-[0.25em]"
              >
                EXPLORE MULOCOIN
              </Link>
            </div>

            <p className="mt-10 text-[0.65rem] muted-text uppercase tracking-widest">
              {MULOCOIN.name} · {MULOCOIN.symbol} · Built on Solana
            </p>
          </div>
        </section>
      </Reveal>
    </div>
  );
}