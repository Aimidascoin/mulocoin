import type { Metadata } from "next";
import Link from "next/link";
import { JsonLd } from "@/components/seo/JsonLd";
import { GlassCard } from "@/components/ui/GlassCard";
import { absoluteUrl, buildPageMetadata } from "@/lib/seo";
import {
  LEARN_HUB_PATH,
  LEARNING_CATEGORIES,
  LEARNING_GUIDES,
  LEARNING_MODIFIED_AT,
} from "@/lib/learning-guides";

const PATH = LEARN_HUB_PATH;

export const metadata: Metadata = buildPageMetadata({
  title: "Solana Staking Learning Hub | MuloCoin",
  description:
    "Plain-English Solana guides: how to stake and unstake SOL, native vs liquid staking, mSOL vs JitoSOL, wallet safety, bonding curves, graduation, token safety and how to buy MULO. Live data only — no APY projections.",
  path: PATH,
  keywords: [
    "Solana staking guides",
    "learn Solana staking",
    "liquid staking explained",
    "stake SOL safely",
    "mSOL JitoSOL guide",
  ],
});

export default function LearnHubPage() {
  const collectionJsonLd = {
    "@context": "https://schema.org",
    "@type": "CollectionPage",
    name: "Solana staking learning guides",
    description:
      "Plain-English guides about staking SOL, backed by live on-chain data and published provider settings.",
    url: absoluteUrl(PATH),
    dateModified: LEARNING_MODIFIED_AT,
  };
  const breadcrumbJsonLd = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "Home", item: absoluteUrl("/") },
      { "@type": "ListItem", position: 2, name: "Learn", item: absoluteUrl(PATH) },
    ],
  };

  return (
    <div className="space-y-12 md:space-y-16">
      <JsonLd
        data={[collectionJsonLd, breadcrumbJsonLd]}
        id="learn-hub-jsonld"
      />

      <nav aria-label="Breadcrumb" className="text-[0.7rem] muted-text">
        <ol className="flex items-center gap-1.5">
          <li>
            <Link href="/" className="hover:text-gold-strong">
              Home
            </Link>
          </li>
          <li aria-hidden="true">/</li>
          <li className="text-foreground/80">Learn</li>
        </ol>
      </nav>

      <section className="text-center max-w-3xl mx-auto">
        <p className="text-[0.65rem] font-bold uppercase tracking-[0.35em] text-gold-strong">
          Learning hub
        </p>
        <h1 className="mt-5 text-4xl md:text-5xl font-black leading-tight text-white">
          Understand staking before you sign
        </h1>
        <p className="mt-4 text-sm md:text-base muted-text leading-relaxed max-w-2xl mx-auto">
          Short, plain-English guides about staking SOL. Every comparison uses
          live mainnet data or published provider settings. No APY projections,
          no simulated gains, no screenshots of someone else&apos;s return.
        </p>
      </section>

      <figure className="mx-auto max-w-3xl space-y-3">
        <p className="text-center text-[0.65rem] font-bold uppercase tracking-[0.3em] text-gold-strong">
          Watch first — staking in simple English (about 1 minute)
        </p>
        <video
          className="aspect-video w-full rounded-2xl border border-gold/30 bg-black"
          controls
          preload="metadata"
          playsInline
          poster="/video/learn-staking-explainer-poster.jpg"
        >
          <source src="/video/learn-staking-explainer.mp4" type="video/mp4" />
          Your browser cannot play this video. Read the transcript below.
        </video>
        <figcaption>
          <details className="text-sm text-foreground/80">
            <summary className="cursor-pointer text-xs font-semibold gold-text">
              Video transcript
            </summary>
            <p className="mt-2 leading-relaxed">
              Before you stake SOL, watch this first minute. Understand staking,
              before you sign. Staking means you lock some SOL to help keep the
              Solana network safe and working. Your SOL stays in your wallet.
              But rewards are not promised, and the price of SOL can go down. We
              never ask for your seed phrase. You read the amount, and you sign
              yourself. No one can sign for you. There are two simple types.
              Native staking is direct, but exiting can take time. Liquid
              staking gives you a token, like mSOL or JitoSOL, that you can
              trade. When you unstake, there can be a waiting time. This is
              called epochs. A fast exit can cost extra. Please remember the
              risks. The price can fall. A validator can perform badly. A
              contract can fail. A liquid token price can differ from SOL.
              There is no sure profit. Learn first. Sign later. Read the short
              guides at mulocoin.online/learn.
            </p>
          </details>
        </figcaption>
      </figure>

      <GlassCard className="mx-auto max-w-3xl space-y-2">
        <p className="text-[0.65rem] font-bold uppercase tracking-[0.3em] text-gold-strong">
          How to read these guides
        </p>
        <p className="text-sm text-foreground leading-relaxed">
          Each page answers one question, shows what the dashboard actually
          reads from the chain, and links back here. If a number cannot be
          verified live, we leave it out rather than estimate it.
        </p>
      </GlassCard>

      {LEARNING_CATEGORIES.map((category) => {
        const guides = LEARNING_GUIDES.filter((g) => g.category === category);
        if (guides.length === 0) return null;
        return (
          <section key={category} className="space-y-3">
            <h2 className="text-lg md:text-xl font-bold text-foreground">
              {category}
            </h2>
            <div className="grid gap-3 md:grid-cols-2">
              {guides.map((guide) => (
                <Link
                  key={guide.path}
                  href={guide.path}
                  className="glass-card p-5 block transition-colors hover:border-gold/40"
                >
                  <h3 className="text-sm font-bold text-foreground">
                    {guide.title}
                  </h3>
                  <p className="mt-2 text-[0.85rem] muted-text leading-relaxed">
                    {guide.description}
                  </p>
                  <p className="mt-3 text-xs font-semibold gold-text">
                    Read guide →
                  </p>
                </Link>
              ))}
            </div>
          </section>
        );
      })}

      <section className="rounded-2xl border border-gold/30 bg-gold/[0.05] px-6 md:px-10 py-10 text-center">
        <p className="text-[0.65rem] font-bold uppercase tracking-[0.3em] text-gold-strong mb-3">
          See the numbers behind the guides
        </p>
        <h2 className="text-2xl md:text-3xl font-black uppercase tracking-wide text-white leading-tight">
          Real deposits. Live value. No projections.
        </h2>
        <p className="mt-3 text-sm muted-text leading-relaxed max-w-2xl mx-auto">
          The proof page reads one wallet&apos;s own signed mainnet deposits and
          live staking balances. Explorer links are included for every deposit.
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          <Link
            href="/proof"
            className="rounded-full border border-gold/30 bg-gold/10 px-6 py-2.5 text-xs font-semibold text-gold-strong hover:bg-gold/20"
          >
            Real on-chain proof →
          </Link>
          <Link
            href="/staking"
            className="rounded-full border border-white/15 px-6 py-2.5 text-xs font-semibold text-foreground/80 hover:bg-white/5"
          >
            Open staking →
          </Link>
        </div>
      </section>
    </div>
  );
}
