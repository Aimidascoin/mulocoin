import type { Metadata } from "next";
import { LearningPage } from "@/components/seo/LearningPage";
import { LiveProviderData } from "@/components/seo/LiveProviderData";
import { buildPageMetadata } from "@/lib/seo";

const PATH = "/learn/native-vs-liquid-staking-solana";

export const metadata: Metadata = buildPageMetadata({
  title: "Native vs Liquid Staking on Solana | Simple Guide",
  description:
    "Understand native staking vs liquid staking on Solana: validator control, exit timing, liquidity, and risk. Compare live pool data without APY projections.",
  path: PATH,
  keywords: [
    "native vs liquid staking Solana",
    "Solana native staking",
    "Solana liquid staking",
    "mSOL JitoSOL liquid staking",
  ],
});

export default function NativeVsLiquidStakingPage() {
  return (
    <LearningPage
      eyebrow="Solana staking guide"
      title="Native vs liquid staking"
      summary="One route gives you a stake account and direct validator control. The other gives you a token that tracks staked SOL. Here is the difference in plain English."
      shortAnswer="Native staking means delegating SOL to a validator and keeping a stake account. Liquid staking means depositing SOL into a pool and receiving a token such as mSOL or JitoSOL. Choose native for direct control, liquid for flexibility."
      path={PATH}
      liveData={<LiveProviderData />}
      sections={[
        {
          heading: "1. Native staking: direct delegation",
          paragraphs: [
            "With native staking, your SOL stays in a stake account that your wallet owns. You delegate to a validator, and rewards are paid into the stake account each epoch. You can change or withdraw the delegation, but activation and deactivation follow Solana's epoch timing rather than happening instantly.",
            "The main benefit is control. You pick the validator, you can see the stake account directly, and there is no liquid staking token contract between you and the stake. The trade-off is that your stake is less flexible while it is active or cooling down.",
          ],
        },
        {
          heading: "2. Liquid staking: a token that tracks staked SOL",
          paragraphs: [
            "With liquid staking, you deposit SOL into a stake pool and receive a token. The pool stakes the SOL across validators, and the token's SOL exchange rate rises as the underlying stake earns rewards. You can hold the token, transfer it, or use it in supported Solana apps.",
            "The benefit is flexibility. You keep an asset that can move while the underlying SOL stays staked. The trade-off is that you accept provider, smart-contract, and liquidity risk in addition to the normal risks of staking.",
          ],
        },
        {
          heading: "3. Side-by-side checklist",
          paragraphs: [
            "Neither route is universally safer or more profitable. The right choice depends on what you want to control and how quickly you may need to exit.",
          ],
          bullets: [
            "Validator choice: native lets you choose; a liquid pool provider manages validator selection.",
            "Exit timing: native follows epoch deactivation; liquid offers instant and delayed routes with different costs.",
            "Flexibility: native stake accounts are not transferable in the same way a token is; liquid staking tokens can be held or used in supported apps.",
            "Extra risk: liquid staking adds provider and smart-contract risk; native staking adds validator performance and commission considerations.",
            "Visibility: native rewards land in the stake account; liquid rewards mainly appear through the token exchange rate.",
          ],
        },
        {
          heading: "4. How rewards appear in each route",
          paragraphs: [
            "Native rewards are paid per epoch to the stake account. Liquid staking rewards are reflected in the exchange rate between the token and SOL, so the same token balance can represent more SOL over time. That is why comparing token balances is not enough; you need the live rate.",
            "MuloCoin never converts that into an APY estimate. The personal growth view on /staking is built from your real on-chain deposits, daily snapshots, and current balance. If that history does not exist, the report stays flat instead of guessing.",
          ],
        },
        {
          heading: "5. Which route fits you?",
          paragraphs: [
            "If you want maximum direct control and are comfortable with epoch waits, native staking is the simpler mental model. If you want an asset you can keep fluid inside Solana apps, liquid staking may fit better after you understand the provider risks.",
            "Whichever route you choose, the transaction still has to be signed by your wallet. MuloCoin does not custody funds, and no backend process can move your SOL or tokens on your behalf.",
          ],
        },
      ]}
      faqs={[
        {
          question: "Can I pick my validator with liquid staking?",
          answer:
            "No. The liquid staking provider manages validator selection inside its pool. If direct validator choice matters to you, native staking is the clearer fit.",
        },
        {
          question: "Can I use a liquid staking token in DeFi?",
          answer:
            "Often yes, but only in integrations that explicitly support that token. Each extra protocol adds its own risk, and a token price in an app can differ from the pool exchange rate.",
        },
        {
          question: "Which option is safer?",
          answer:
            "It depends on the risk you mean. Native staking avoids the liquid staking provider's smart contracts but has validator performance and epoch-delay considerations. Liquid staking adds provider and liquidity risk while giving you a flexible token.",
        },
        {
          question: "Do both routes earn rewards?",
          answer:
            "The underlying stake can earn protocol rewards in both cases. Native rewards go to the stake account per epoch. Liquid staking rewards are mainly reflected in the token's SOL exchange rate, minus published provider fees.",
        },
        {
          question: "What data does MuloCoin show here?",
          answer:
            "Live mainnet pool exchange rates, published provider settings, and your own deposit-based history on /staking. No APY projections, demo balances, or simulated gains.",
        },
      ]}
      related={[
        { label: "How to stake SOL", href: "/learn/how-to-stake-sol" },
        { label: "mSOL vs JitoSOL", href: "/learn/msol-vs-jitosol" },
        { label: "Is staking SOL safe?", href: "/learn/is-staking-sol-safe" },
        { label: "Real on-chain proof", href: "/proof" },
      ]}
    />
  );
}
