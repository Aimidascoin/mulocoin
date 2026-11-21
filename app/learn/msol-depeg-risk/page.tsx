import type { Metadata } from "next";
import { LearningPage } from "@/components/seo/LearningPage";
import { LiveProviderData } from "@/components/seo/LiveProviderData";
import { buildPageMetadata } from "@/lib/seo";

const PATH = "/learn/msol-depeg-risk";

export const metadata: Metadata = buildPageMetadata({
  title: "mSOL Depeg Risk Explained | Price vs Pool Exchange Rate",
  description:
    "Understand what an mSOL depeg means: market price versus the on-chain pool exchange rate, why they diverge, and what to check before exiting. Live data, no projections.",
  path: PATH,
  keywords: [
    "mSOL depeg",
    "mSOL price vs SOL",
    "liquid staking depeg risk",
    "Marinade mSOL exchange rate",
  ],
});

export default function MsolDepegRiskPage() {
  return (
    <LearningPage
      eyebrow="Liquid staking risk"
      title="mSOL depeg risk explained"
      summary="A depeg is a difference between two prices. Knowing which one your dashboard uses helps you read an exit quote honestly."
      shortAnswer="mSOL has a pool exchange rate (how much SOL the token represents on-chain) and a market price (what someone will pay for it). A depeg is when the market price falls below the exchange-rate value. MuloCoin values positions from the live on-chain rate and shows the exact exit quote — it never promises a market price."
      path={PATH}
      liveData={<LiveProviderData />}
      sections={[
        {
          heading: "1. Two numbers, not one",
          paragraphs: [
            "The pool exchange rate is calculated from the Marinade stake pool account: total lamports divided by pool token supply. It is a measured on-chain value and it rises or falls with the underlying stake.",
            "The market price is whatever buyers and sellers agree on where mSOL trades. It can sit above or below the pool rate. Confusing the two is the most common reason a position looks wrong in a wallet.",
          ],
        },
        {
          heading: "2. What a depeg looks like",
          paragraphs: [
            "A depeg means the market price is below the value implied by the pool exchange rate. It can happen when sellers want out faster than liquidity can absorb, when exit routes are slow, or when confidence in the provider or the wider market falls.",
            "A depeg does not by itself mean the underlying stake is gone. It means the token is trading at a discount to its on-chain claim. The discount can widen or close, and neither direction is guaranteed.",
          ],
        },
        {
          heading: "3. What MuloCoin uses for your position",
          paragraphs: [
            "The staking dashboard reports the SOL equivalent from the live pool exchange rate, not from a market quote. That makes the number reproducible from the chain. The exit quote is separate: it shows the cost and expected SOL output for the route you chose.",
            "If a rate cannot be read, the dashboard says so rather than substituting a price. /proof applies the same rule: failed reads are shown as unavailable, never as zero.",
          ],
        },
        {
          heading: "4. What to check before you exit",
          paragraphs: [
            "Compare the live pool rate with the exit quote. If you need to exit quickly, an instant route uses available liquidity and charges for it; a delayed route follows protocol timing. The right choice depends on your size and urgency.",
          ],
          bullets: [
            "Read the SOL-per-token rate from the live card above.",
            "Read the exit fee band and expected SOL output before signing.",
            "Check whether the difference is a price discount or an exit cost.",
            "Do not assume the market price will recover before you exit.",
          ],
        },
        {
          heading: "5. Keeping the risk in perspective",
          paragraphs: [
            "Depeg risk is a market and liquidity risk, not a projection. It cannot be predicted from an APY chart. The only honest approach is to look at the current rate, the current quote and your own need for liquidity.",
          ],
        },
      ]}
      faqs={[
        {
          question: "Is mSOL the same as SOL?",
          answer:
            "No. It is a token representing staked SOL. Its SOL value comes from the pool exchange rate, and its market price can differ from that rate.",
        },
        {
          question: "Does a depeg mean my stake is lost?",
          answer:
            "Not necessarily. It usually means the token trades below its on-chain claim. The underlying stake still exists, but exiting at that moment may realise the discount.",
        },
        {
          question: "Which price does MuloCoin show?",
          answer:
            "The position value uses the live on-chain pool exchange rate. The exit quote shows the real cost and expected output for the chosen route. Neither is a forecast.",
        },
        {
          question: "Can I avoid depeg risk entirely?",
          answer:
            "Not while holding a transferable liquid staking token. Native staking avoids this particular market-price risk but has its own activation and deactivation delays.",
        },
        {
          question: "Where can I verify the rate myself?",
          answer:
            "Read the Marinade pool account on-chain, or use the live card above, which reads published settings and rates from the same API as /staking.",
        },
      ]}
      related={[
        { label: "Is liquid staking safe?", href: "/learn/is-liquid-staking-safe" },
        { label: "mSOL vs JitoSOL", href: "/learn/msol-vs-jitosol" },
        { label: "How to unstake SOL", href: "/learn/how-to-unstake-sol" },
        { label: "Real on-chain proof", href: "/proof" },
      ]}
    />
  );
}
