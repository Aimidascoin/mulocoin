import type { Metadata } from "next";
import { LearningPage } from "@/components/seo/LearningPage";
import { LiveProviderData } from "@/components/seo/LiveProviderData";
import { buildPageMetadata } from "@/lib/seo";

const PATH = "/learn/is-liquid-staking-safe";

export const metadata: Metadata = buildPageMetadata({
  title: "Is Liquid Staking Safe? Real Risks Explained | MuloCoin",
  description:
    "A plain look at liquid staking risk: smart contracts, depegs, liquidity, validators and exit timing. No guarantees, no APY projections — only what you can verify live.",
  path: PATH,
  keywords: [
    "is liquid staking safe",
    "liquid staking risks",
    "mSOL risk",
    "JitoSOL risk",
    "stake pool smart contract risk",
  ],
});

export default function IsLiquidStakingSafePage() {
  return (
    <LearningPage
      eyebrow="Solana staking safety"
      title="Is liquid staking safe?"
      summary="No staking is risk-free. Liquid staking adds a token and a provider on top of staking, so the honest answer is a list of specific risks."
      shortAnswer="Liquid staking means holding a token that represents staked SOL. That adds smart-contract, market-price, liquidity, provider and exit-timing risk on top of ordinary validator risk. MuloCoin never promises safety or returns — it shows live rates, published settings and the exact quote before you sign."
      path={PATH}
      liveData={<LiveProviderData />}
      sections={[
        {
          heading: "1. Contract and protocol risk",
          paragraphs: [
            "A liquid staking token is issued by a program. A bug, an upgrade or an admin action in that program can affect your claim. This is risk that native staking does not carry in the same way.",
            "Read the provider's published documentation, and remember that a widely used token is not automatically risk-free. The live card above shows published settings, not an audit verdict.",
          ],
        },
        {
          heading: "2. Price risk and depegs",
          paragraphs: [
            "There are two numbers to keep separate: the pool exchange rate (how much SOL the token represents on-chain) and the market price where the token trades. They can move apart. If the market price falls below the exchange-rate value, people call that a depeg.",
            "A depeg can make an exit more expensive than the pool rate suggests. MuloCoin uses the on-chain SOL equivalent for position values and shows the exact exit quote before you sign; it does not promise any market price.",
          ],
        },
        {
          heading: "3. Liquidity and exit timing",
          paragraphs: [
            "An instant exit uses available liquidity and charges for it. A delayed exit follows the provider's unstake timing. In stressed markets, liquidity can be thinner and instant exit costs can change.",
            "Check the liquidity label in the live card and the exact exit quote. Do not assume you can exit a large position at the same cost as a small one.",
          ],
        },
        {
          heading: "4. Validator and slashing risk",
          paragraphs: [
            "The underlying SOL is still delegated to validators. Poor performance or protocol penalties affect the pool, even though you never chose those validators yourself. Diversification across a provider's validator set reduces single-validator concentration, not the category of risk.",
          ],
        },
        {
          heading: "5. A checklist before you stake",
          paragraphs: [
            "The goal is not to find a risk-free option — there is none. It is to know which risks you are taking and to size the position accordingly.",
          ],
          bullets: [
            "Read the live exchange rate and published fees, not an APY screenshot.",
            "Check the exit route and whether its cost fits your plans.",
            "Keep a SOL reserve for fees rather than staking your entire balance.",
            "Sign only a transaction whose output and fee you have read in your wallet.",
            "Verify any claim against the chain through /proof or an explorer.",
          ],
        },
      ]}
      faqs={[
        {
          question: "Can I lose my staked SOL with liquid staking?",
          answer:
            "Yes, risk exists: contract bugs, depegs, thin liquidity, validator penalties and exit timing can all reduce what you recover. MuloCoin does not guarantee principal or returns.",
        },
        {
          question: "Is my token always redeemable 1:1 for SOL?",
          answer:
            "No. The token's SOL value follows the pool exchange rate, and instant exits use liquidity at a quoted cost. Delayed exits follow protocol timing.",
        },
        {
          question: "Does MuloCoin hold the tokens?",
          answer:
            "No. The site is non-custodial. It builds a transaction, your wallet signs it, and the resulting token or stake account stays in your wallet.",
        },
        {
          question: "Do these pages show APY?",
          answer:
            "No. APY requires assumptions about future rewards, fees and validator behaviour. These guides show measured rates and published settings only.",
        },
        {
          question: "How can I verify a claim myself?",
          answer:
            "Open /proof for real deposits and live balances with explorer links, or read the pool account and published settings directly. If a number has no source, treat it as marketing.",
        },
      ]}
      related={[
        { label: "Is staking SOL safe?", href: "/learn/is-staking-sol-safe" },
        { label: "mSOL depeg risk", href: "/learn/msol-depeg-risk" },
        { label: "How to unstake SOL", href: "/learn/how-to-unstake-sol" },
        { label: "Real on-chain proof", href: "/proof" },
      ]}
    />
  );
}
