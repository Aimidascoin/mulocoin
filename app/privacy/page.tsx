import type { Metadata } from "next";
import { buildPageMetadata } from "@/lib/seo";
import { GlassCard } from "@/components/ui/GlassCard";

export const metadata: Metadata = buildPageMetadata({
  title: "Privacy Policy",
  description:
    "Privacy policy for the MuloCoin Dashboard — what data is collected and how it is handled.",
  path: "/privacy",

});

export default function PrivacyPage() {
  return (
    <div className="space-y-6">
      <p className="muted-text text-sm">
        Last updated: September 2026
      </p>

      <GlassCard>
        <h2 className="text-lg font-bold text-foreground mb-4">
          Overview
        </h2>
        <p className="muted-text text-sm leading-relaxed">
          The MuloCoin Dashboard is designed to minimize data collection. This
          policy explains what data is handled and how.
        </p>
      </GlassCard>

      <GlassCard>
        <h2 className="text-lg font-bold text-foreground mb-4">
          No Server-Side Personal Data
        </h2>
        <p className="muted-text text-sm leading-relaxed">
          The dashboard does not collect, store, or process any personal data
          on its servers. There are no user accounts, no sign-up forms, and no
          server-side analytics tracking.
        </p>
      </GlassCard>

      <GlassCard>
        <h2 className="text-lg font-bold text-foreground mb-4">
          Wallet Addresses
        </h2>
        <p className="muted-text text-sm leading-relaxed">
          Wallet addresses are public on the Solana blockchain. Any wallet
          address you connect or view on this dashboard is already publicly
          visible on-chain. The dashboard reads this data directly from the
          Solana RPC and does not log or store your address on any server.
        </p>
      </GlassCard>

      <GlassCard>
        <h2 className="text-lg font-bold text-foreground mb-4">
          Local / Client-Side Storage
        </h2>
        <p className="muted-text text-sm leading-relaxed">
          Some features such as price alerts may optionally persist data in your
          browser&apos;s local storage. This data never leaves your device. A
          server-side persistence option exists in the codebase but requires a
          <span className="font-mono text-foreground/80"> DATABASE_URL</span>{" "}
          environment variable, which is currently unset. As a result, all alert
          data stays exclusively in your browser.
        </p>
      </GlassCard>

      <GlassCard>
        <h2 className="text-lg font-bold text-foreground mb-4">
          Analytics &amp; Tracking
        </h2>
        <p className="muted-text text-sm leading-relaxed">
          The MuloCoin Dashboard does not use any third-party analytics scripts,
          advertising trackers, or fingerprinting technologies.
        </p>
      </GlassCard>

      <GlassCard>
        <h2 className="text-lg font-bold text-foreground mb-4">
          Clearing Your Data
        </h2>
        <p className="muted-text text-sm leading-relaxed">
          To remove any locally stored data, clear your browser&apos;s local
          storage for this site. This will remove all persisted preferences and
          alerts.
        </p>
      </GlassCard>
    </div>
  );
}
