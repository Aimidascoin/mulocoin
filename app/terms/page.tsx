import type { Metadata } from "next";
import { buildPageMetadata } from "@/lib/seo";
import { GlassCard } from "@/components/ui/GlassCard";

export const metadata: Metadata = buildPageMetadata({
  title: "Terms of Use",
  description:
    "Terms of use for the MuloCoin Dashboard — informational platform terms and conditions.",
  path: "/terms",

});

export default function TermsPage() {
  return (
    <div className="space-y-6">
      <p className="muted-text text-sm">
        Last updated: September 2026
      </p>

      <GlassCard>
        <h2 className="text-lg font-bold text-foreground mb-4">
          Acceptance of Terms
        </h2>
        <p className="muted-text text-sm leading-relaxed">
          By accessing or using the MuloCoin Dashboard, you agree to these
          Terms of Use. If you do not agree, do not use the platform.
        </p>
      </GlassCard>

      <GlassCard>
        <h2 className="text-lg font-bold text-foreground mb-4">
          Informational Platform
        </h2>
        <p className="muted-text text-sm leading-relaxed">
          The MuloCoin Dashboard is an informational tool that displays data
          sourced from the Solana blockchain. It is not a financial advisor,
          broker, exchange, or custodian. Nothing on this platform constitutes
          financial, legal, or investment advice.
        </p>
      </GlassCard>

      <GlassCard>
        <h2 className="text-lg font-bold text-foreground mb-4">
          Governance-Free Token
        </h2>
        <p className="muted-text text-sm leading-relaxed">
          MuloCoin ({`$MULO`}) is a community token with no inherent governance
          rights, equity stake, or claim on any entity. Holding {`$MULO`} does
          not confer ownership, voting rights, or any expectation of profit.
        </p>
      </GlassCard>

      <GlassCard>
        <h2 className="text-lg font-bold text-foreground mb-4">
          No Guarantee of Value
        </h2>
        <p className="muted-text text-sm leading-relaxed">
          Cryptocurrency tokens are volatile and speculative. There is no
          guarantee that {`$MULO`} will retain any value. You may lose some or
          all of your investment. Past performance is not indicative of future
          results.
        </p>
      </GlassCard>

      <GlassCard>
        <h2 className="text-lg font-bold text-foreground mb-4">
          Your Responsibility
        </h2>
        <p className="muted-text text-sm leading-relaxed">
          You are solely responsible for your own transactions. Always verify
          transaction details before confirming. Never invest more than you can
          afford to lose. It is your responsibility to comply with applicable
          laws and regulations in your jurisdiction.
        </p>
      </GlassCard>

      <GlassCard>
        <h2 className="text-lg font-bold text-foreground mb-4">
          Platform Changes
        </h2>
        <p className="muted-text text-sm leading-relaxed">
          We may update, modify, or discontinue the MuloCoin Dashboard at any
          time without prior notice. Features may change or become unavailable.
        </p>
      </GlassCard>

      <GlassCard>
        <h2 className="text-lg font-bold text-foreground mb-4">
          No Warranty
        </h2>
        <p className="muted-text text-sm leading-relaxed">
          The MuloCoin Dashboard is provided &quot;as is&quot; and &quot;as
          available&quot; without warranties of any kind, express or implied.
          We do not warrant that the platform will be error-free, uninterrupted,
          or free of harmful components.
        </p>
      </GlassCard>
    </div>
  );
}
