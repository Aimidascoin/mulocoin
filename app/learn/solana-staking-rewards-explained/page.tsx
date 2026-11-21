import type { Metadata } from "next";
import { LearningPage } from "@/components/seo/LearningPage";
import { LiveProviderData } from "@/components/seo/LiveProviderData";
import { buildPageMetadata } from "@/lib/seo";

const PATH = "/learn/solana-staking-rewards-explained";

export const metadata: Metadata = buildPageMetadata({
  title: "Solana Staking Rewards Explained | No APY Guesses",
  description:
    "Understand where Solana staking rewards come from, how native and liquid rewards appear, and why MuloCoin uses real deposits instead of APY estimates.",
  path: PATH,
  keywords: [
    "Solana staking rewards explained",
    "SOL staking rewards",
    "mSOL exchange rate",
    "JitoSOL rewards",
  ],
});

export default function SolanaStakingRewardsExplainedPage() {
  return (
    <LearningPage
      eyebrow="How staking works"
      title="Solana staking rewards explained"
      summary="Where rewards come from, how they show up in native and liquid staking, and why a fixed APY number is the wrong way to measure them."
      shortAnswer="Staking rewards come from Solana protocol rewards and, for some providers, extra network rewards. Native staking pays them into a stake account per epoch; liquid staking mainly reflects them in the token's SOL exchange rate. MuloCoin never projects an APY."
      path={PATH}
      liveData={<LiveProviderData />}
      sections={[
        {
          heading: "1. Where Solana staking rewards come from",
          paragraphs: [
            "Solana rewards stake participants through protocol issuance and a share of transaction fees. Validators produce blocks and receive rewards, and delegators who stake with them receive their share according to the validator's terms.",
            "Some providers add another source. Jito, for example, is associated with MEV rewards that can flow into JitoSOL. That is a provider-specific factor, not a guaranteed extra return.",
          ],
        },
        {
          heading: "2. Native staking: rewards per epoch",
          paragraphs: [
            "With native staking, rewards are paid into your stake account each epoch. You can see the stake account in your wallet and decide whether to leave rewards there to compound or withdraw them when the stake is deactivated.",
            "The amount you actually receive depends on validator performance, commission, and how long the stake is active. That is why a single APY number cannot describe a native stake accurately for every wallet.",
          ],
        },
        {
          heading: "3. Liquid staking: rewards through the exchange rate",
          paragraphs: [
            "With mSOL or JitoSOL, rewards mainly appear as a change in SOL per token. The pool's stake earns rewards, the pool's on-chain exchange rate changes, and the same token balance can represent more SOL over time.",
            "The rate is a measured value from the pool account. It is not a prediction. MuloCoin shows it live so you can compare the actual token-to-SOL relationship before depositing or exiting.",
          ],
        },
        {
          heading: "4. Personal growth is not an APY",
          paragraphs: [
            "An APY is a forecast built from assumptions. MuloCoin does not use it. The growth report on /staking is built from your real deposit transactions, daily snapshots, and current balance, all denominated in SOL.",
            "If there is not enough real history, the report says so and stays flat. It never fills the gap with a projected number. This keeps the page honest when you have just deposited or when the snapshot history is incomplete.",
          ],
        },
        {
          heading: "5. What changes your actual outcome",
          paragraphs: [
            "Validator performance, provider fees, network costs, exit timing, and SOL's market price all affect what you end up with. A liquid staking token's market price can also differ from its pool exchange rate.",
            "Before you sign, read the live quote and the disclosed fees. After you deposit, use /staking to follow your real position instead of relying on an estimated yield chart.",
          ],
          bullets: [
            "Validator uptime and commission affect native rewards.",
            "Provider settings affect how much of the pool's rewards reach the token.",
            "Instant and delayed exits have different costs and timing.",
            "SOL price movement is separate from staking rewards.",
          ],
        },
      ]}
      faqs={[
        {
          question: "Why does MuloCoin not show an APY?",
          answer:
            "Because APY is a projection. It assumes future rewards, fees, and validator performance stay constant. Those assumptions are frequently wrong, so we show measured exchange rates and your own real deposit history instead.",
        },
        {
          question: "How do I see what I actually earned?",
          answer:
            "Open /staking after making a real deposit. The growth report uses your actual deposit basis, daily snapshots, and current balance. If there is not enough history, it says so instead of inventing a gain.",
        },
        {
          question: "Does a rising exchange rate guarantee profit?",
          answer:
            "No. The exchange rate can rise while the market price of SOL falls, and fees and exit costs still apply. It measures the token's claim on staked SOL, not a guaranteed profit in cash terms.",
        },
        {
          question: "Are rewards paid every day?",
          answer:
            "Native rewards are paid per Solana epoch. Liquid staking rewards are reflected as the pool exchange rate updates, so the token balance itself may stay the same while its SOL value changes.",
        },
        {
          question: "Do fees reduce staking rewards?",
          answer:
            "Yes. Provider reward fees affect the liquid staking rate, and exit routes can have their own costs. MuloCoin's deposit fee is disclosed in the quote before you sign, and withdrawals have no MuloCoin platform fee.",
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
