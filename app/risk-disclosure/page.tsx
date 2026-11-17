import type { Metadata } from "next";
import { buildPageMetadata } from "@/lib/seo";
import { GlassCard } from "@/components/ui/GlassCard";

export const metadata: Metadata = buildPageMetadata({
  title: "Risk Disclosure",
  description:
    "Important risk disclosures for MuloCoin ($MULO) — trading risks, volatility, and smart-contract considerations.",
  path: "/risk-disclosure",

});

export default function RiskDisclosurePage() {
  return (
    <div className="space-y-6">
      <p className="muted-text text-sm">
        Last updated: September 2026
      </p>

      <GlassCard>
        <h2 className="text-lg font-bold text-foreground mb-4">
          Volatility &amp; High Risk
        </h2>
        <p className="muted-text text-sm leading-relaxed">
          MuloCoin ({`$MULO`}) is a highly volatile, speculative asset. Token
          prices can fluctuate dramatically in short periods. You may lose some
          or all of the value of your holdings. There is no guaranteed return.
        </p>
      </GlassCard>

      <GlassCard>
        <h2 className="text-lg font-bold text-foreground mb-4">
          Bonding Curve Risks
        </h2>
        <p className="muted-text text-sm leading-relaxed">
          The bonding-curve mechanism means early participants may see different
          outcomes than later participants. Graduation to a DEX pool does not
          guarantee continued trading activity or liquidity. The bonding curve
          is an experimental launch mechanism and has inherent risks.
        </p>
      </GlassCard>

      <GlassCard>
        <h2 className="text-lg font-bold text-foreground mb-4">
          Possible Loss to Zero
        </h2>
        <p className="muted-text text-sm leading-relaxed">
          There is no floor price for {`$MULO`}. The token could lose all of its
          value. Never invest more than you can afford to lose entirely.
        </p>
      </GlassCard>

      <GlassCard>
        <h2 className="text-lg font-bold text-foreground mb-4">
          Smart-Contract &amp; Trading Risk
        </h2>
        <p className="muted-text text-sm leading-relaxed">
          Interacting with on-chain smart contracts carries technical risks
          including but not limited to: bugs, exploits, network congestion, RPC
          failures, MEV (miner extractable value), and failed transactions.
          Transactions on the Solana blockchain are irreversible.
        </p>
      </GlassCard>

      <GlassCard>
        <h2 className="text-lg font-bold text-foreground mb-4">
          Not Investment Advice
        </h2>
        <p className="muted-text text-sm leading-relaxed">
          Nothing on the MuloCoin Dashboard constitutes financial, legal, or
          investment advice. All data is informational and sourced from public
          blockchain data. You should consult a qualified professional before
          making any financial decisions.
        </p>
      </GlassCard>

      <GlassCard>
        <h2 className="text-lg font-bold text-foreground mb-4">
          Not a Security
        </h2>
        <p className="muted-text text-sm leading-relaxed">
          {`$MULO`} is a community token, not a security. It does not represent
          equity, debt, or any form of financial instrument. Regulatory
          treatment of digital assets varies by jurisdiction and may change.
        </p>
      </GlassCard>

      <GlassCard>
        <h2 className="text-lg font-bold text-foreground mb-4">
          Liquidity Risk
        </h2>
        <p className="muted-text text-sm leading-relaxed">
          A holder may not be able to sell a desired amount at or near the
          displayed market price. Liquidity on a bonding curve and on smaller
          markets can be thin, so large sells can move the price down
          significantly, and there is no guarantee a buyer exists at any given
          moment.
        </p>
      </GlassCard>

      <GlassCard>
        <h2 className="text-lg font-bold text-foreground mb-4">
          Market Manipulation Risk
        </h2>
        <p className="muted-text text-sm leading-relaxed">
          Small markets can experience substantial price movements from
          relatively small trades. Prices may be affected by coordinated
          buying or selling, wash trading, or other manipulative activity that
          is outside the MuloCoin team&apos;s control.
        </p>
      </GlassCard>

      <GlassCard>
        <h2 className="text-lg font-bold text-foreground mb-4">
          Verify Every Transaction
        </h2>
        <p className="muted-text text-sm leading-relaxed">
          Always verify transaction details — including token amounts, slippage
          tolerance, and recipient addresses — before confirming. Transactions
          on-chain cannot be reversed.
        </p>
      </GlassCard>
    </div>
  );
}
