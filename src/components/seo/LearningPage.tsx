import type { ReactNode } from "react";
import Link from "next/link";
import { JsonLd } from "@/components/seo/JsonLd";
import { GlassCard } from "@/components/ui/GlassCard";
import { SITE_NAME, absoluteUrl } from "@/lib/seo";
import {
  LEARN_HUB_PATH,
  LEARNING_MODIFIED_AT,
  LEARNING_PUBLISHED_AT,
} from "@/lib/learning-guides";

export interface LearningSection {
  heading: string;
  paragraphs: string[];
  bullets?: string[];
}

export interface LearningFaq {
  question: string;
  answer: string;
}

export interface LearningRelatedLink {
  label: string;
  href: string;
}

export interface LearningPageProps {
  eyebrow: string;
  title: string;
  summary: string;
  shortAnswer: string;
  path: string;
  sections: LearningSection[];
  faqs: LearningFaq[];
  related: LearningRelatedLink[];
  liveData?: ReactNode;
}

/**
 * Shared layout for the plain-English staking explainers. Every visible FAQ is
 * also emitted as FAQPage structured data, and the heading/description are
 * reused for Article structured data, so the markup cannot drift from the page.
 */
export function LearningPage({
  eyebrow,
  title,
  summary,
  shortAnswer,
  path,
  sections,
  faqs,
  related,
  liveData,
}: LearningPageProps) {
  const articleJsonLd = {
    "@context": "https://schema.org",
    "@type": "Article",
    mainEntityOfPage: { "@type": "WebPage", "@id": absoluteUrl(path) },
    headline: title,
    description: summary,
    author: { "@type": "Organization", name: SITE_NAME },
    publisher: { "@type": "Organization", name: SITE_NAME },
    datePublished: LEARNING_PUBLISHED_AT,
    dateModified: LEARNING_MODIFIED_AT,
  };

  const faqJsonLd = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: faqs.map((item) => ({
      "@type": "Question",
      name: item.question,
      acceptedAnswer: { "@type": "Answer", text: item.answer },
    })),
  };

  const breadcrumbJsonLd = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "Home", item: absoluteUrl("/") },
      { "@type": "ListItem", position: 2, name: "Learn", item: absoluteUrl(LEARN_HUB_PATH) },
      { "@type": "ListItem", position: 3, name: title, item: absoluteUrl(path) },
    ],
  };

  // Every guide links back to the hub, so a reader can always find the full
  // index without relying on a menu or an external search result.
  const allRelated = [
    { label: "All learning guides", href: LEARN_HUB_PATH },
    ...related,
  ];

  return (
    <div className="space-y-12 md:space-y-16">
      <JsonLd
        data={[articleJsonLd, faqJsonLd, breadcrumbJsonLd]}
        id="learning-page-jsonld"
      />

      <nav aria-label="Breadcrumb" className="text-[0.7rem] muted-text">
        <ol className="flex flex-wrap items-center gap-1.5">
          <li>
            <Link href="/" className="hover:text-gold-strong">
              Home
            </Link>
          </li>
          <li aria-hidden="true">/</li>
          <li>
            <Link href={LEARN_HUB_PATH} className="hover:text-gold-strong">
              Learn
            </Link>
          </li>
          <li aria-hidden="true">/</li>
          <li className="text-foreground/80">{title}</li>
        </ol>
      </nav>

      <section className="text-center max-w-3xl mx-auto">
        <p className="text-[0.65rem] font-bold uppercase tracking-[0.35em] text-gold-strong">
          {eyebrow}
        </p>
        <h1 className="mt-5 text-4xl md:text-5xl font-black leading-tight text-white">
          {title}
        </h1>
        <p className="mt-4 text-sm md:text-base muted-text leading-relaxed max-w-2xl mx-auto">
          {summary}
        </p>
      </section>

      <GlassCard className="mx-auto max-w-3xl space-y-2">
        <p className="text-[0.65rem] font-bold uppercase tracking-[0.3em] text-gold-strong">
          Short answer
        </p>
        <p className="text-sm md:text-base text-foreground leading-relaxed">
          {shortAnswer}
        </p>
      </GlassCard>

      {liveData && (
        <section className="space-y-3">
          <div className="flex flex-wrap items-end justify-between gap-2">
            <p className="text-[0.65rem] font-bold uppercase tracking-[0.35em] text-gold-strong">
              Live mainnet data
            </p>
            <p className="text-[0.65rem] muted-text">
              Pool accounts, not estimates. No APY is shown.
            </p>
          </div>
          {liveData}
        </section>
      )}

      {sections.map((section) => (
        <section key={section.heading} className="space-y-3">
          <h2 className="text-lg md:text-xl font-bold text-foreground">
            {section.heading}
          </h2>
          <GlassCard className="space-y-3">
            {section.paragraphs.map((paragraph) => (
              <p
                key={paragraph}
                className="text-[0.85rem] md:text-sm muted-text leading-relaxed max-w-4xl"
              >
                {paragraph}
              </p>
            ))}
            {section.bullets && section.bullets.length > 0 && (
              <ul className="space-y-2 pt-1">
                {section.bullets.map((bullet) => (
                  <li key={bullet} className="flex gap-3">
                    <span
                      className="mt-2 h-1 w-1 shrink-0 rounded-full bg-gold"
                      aria-hidden="true"
                    />
                    <span className="text-[0.85rem] md:text-sm muted-text leading-relaxed max-w-4xl">
                      {bullet}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </GlassCard>
        </section>
      ))}

      <section>
        <p className="text-[0.65rem] font-bold uppercase tracking-[0.35em] text-gold-strong mb-3">
          Questions people ask
        </p>
        <div className="mt-4 grid gap-3 md:grid-cols-2">
          {faqs.map((item) => (
            <div key={item.question} className="glass-card p-5">
              <h3 className="text-sm font-bold text-foreground">{item.question}</h3>
              <p className="mt-2 text-[0.85rem] muted-text leading-relaxed">
                {item.answer}
              </p>
            </div>
          ))}
        </div>
      </section>

      <section>
        <p className="text-[0.65rem] font-bold uppercase tracking-[0.35em] text-gold-strong mb-3">
          Keep reading
        </p>
        <div className="mt-4 flex flex-wrap gap-2">
          {allRelated.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className="rounded-full border border-gold/30 bg-gold/5 px-4 py-2 text-xs font-semibold gold-text transition-colors hover:bg-gold/10"
            >
              {item.label}
            </Link>
          ))}
        </div>
      </section>

      <section className="rounded-2xl border border-gold/30 bg-gold/[0.05] px-6 md:px-10 py-10 text-center">
        <p className="text-[0.65rem] font-bold uppercase tracking-[0.35em] text-gold-strong mb-3">
          Ready to check the live numbers?
        </p>
        <h2 className="text-2xl md:text-3xl font-black uppercase tracking-wide text-white leading-tight">
          Open the staking dashboard
        </h2>
        <p className="mt-3 text-sm muted-text leading-relaxed max-w-2xl mx-auto">
          Connect your own wallet, read the exact quote, and sign the transaction
          yourself. MuloCoin never holds your SOL and never moves funds for you.
        </p>
        <Link
          href="/staking"
          className="mt-6 inline-flex items-center justify-center rounded-full bg-gold px-10 py-3.5 text-sm font-black tracking-widest text-black shadow-lg shadow-yellow-900/20 transition-colors hover:bg-yellow-300"
        >
          OPEN STAKING →
        </Link>
      </section>
    </div>
  );
}
