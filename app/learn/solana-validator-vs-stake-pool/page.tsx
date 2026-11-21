import type { Metadata } from "next";
import { LearningPage } from "@/components/seo/LearningPage";
import { LiveProviderData } from "@/components/seo/LiveProviderData";
import { buildPageMetadata } from "@/lib/seo";

const PATH = "/learn/solana-validator-vs-stake-pool";

export const metadata: Metadata = buildPageMetadata({
  title: "Validator vs Stake Pool on Solana | What You Actually Own",
  description:
    "Native staking gives you a stake account delegated to a validator; a stake pool gives you a transferable token. Compare control, exit routes and risk with live mainnet data.",
  path: PATH,
  keywords: [
    "Solana validator vs stake pool",
    "stake account vs liquid staking token",
    "Solana delegation explained",
    "mSOL JitoSOL stake pool",
  ],
});

export default function ValidatorVsStakePoolPage() {
  return (
    <LearningPage
      eyebrow="Solana staking fundamentals"
      title="Validator vs stake pool on Solana"
      summary="Both routes stake SOL, but you own something different in each one. Here is the practical difference."
      shortAnswer="With a validator you keep a stake account delegated to that validator and manage activation and deactivation yourself. With a stake pool you receive a liquid staking token that represents a claim on the pool. The token is transferable; the stake account is not."
      path={PATH}
      liveData={<LiveProviderData />}
      sections={[
        {
          heading: "1. Delegating to a validator",
          paragraphs: [
            "Native staking creates a stake account owned by your wallet and delegated to a validator of your choice. The SOL stays in that account, rewards are paid into it, and activation and deactivation follow epoch boundaries.",
            "You control the validator choice and you can see the stake account directly on-chain. The trade-off is that a stake account cannot be spent like SOL while it is active, and changing validators or exiting takes time.",
          ],
        },
        {
          heading: "2. Joining a stake pool",
          paragraphs: [
            "A liquid staking pool accepts SOL and issues a token such as mSOL or JitoSOL. The token represents your claim on the underlying staked SOL. Its SOL value comes from the pool's on-chain exchange rate, not from a fixed 1:1 promise.",
            "Because the claim is a token, you can hold it, transfer it or use it in supported apps. That flexibility adds smart-contract and liquidity risk that a plain stake account does not have.",
          ],
        },
        {
          heading: "3. Who makes the validator decision",
          paragraphs: [
            "With native staking you pick the validator and carry the consequences of that pick. With a pool, the provider manages delegation across its validator set. You trade direct control for diversification and a transferable token.",
            "Neither approach removes validator risk. Performance and slashing rules still matter; they are simply handled by a different party.",
          ],
        },
        {
          heading: "4. Reading the live comparison",
          paragraphs: [
            "The live card above reads exchange rates from on-chain pool accounts and published reward, exit and liquidity settings from the same API the staking dashboard uses. It does not show an APY, because an APY would require forecasting future rewards and fees.",
            "Use the rate and published settings to compare the two providers, then read the exact quote on /staking before signing. The rate is a measurement at the moment it was read, not a promise.",
          ],
        },
        {
          heading: "5. Which route fits you",
          paragraphs: [
            "Choose native staking when direct validator control and fewer smart-contract layers matter more. Choose a stake pool when you want a transferable token and are comfortable with provider and depeg risk.",
          ],
          bullets: [
            "Need the SOL to stay spendable? Look at the token route, not a stake account.",
            "Want to choose the validator yourself? Use native delegation.",
            "Comparing providers? Use the live rate and published fees, not an APY screenshot.",
          ],
        },
      ]}
      faqs={[
        {
          question: "Can I transfer a native stake account?",
          answer:
            "A stake account is an on-chain account owned by your wallet, not a freely transferable token. Liquid staking tokens exist precisely to make that claim transferable.",
        },
        {
          question: "Is 1 mSOL always worth 1 SOL?",
          answer:
            "No. The token's SOL value comes from the pool exchange rate, and its market price can differ from that rate. Always read the live rate instead of assuming parity.",
        },
        {
          question: "Does a stake pool remove validator risk?",
          answer:
            "No. The provider manages delegation across validators, so you no longer pick one yourself, but validator performance and protocol rules still affect the pool.",
        },
        {
          question: "Which route has lower fees?",
          answer:
            "It depends on the provider's published settings and your exit route. The live card above and the quote on /staking show what is actually published and charged.",
        },
        {
          question: "Can I move between the two routes?",
          answer:
            "Yes, by exiting one position and opening the other. Both exits require your signature, and the quote shows the cost before you approve.",
        },
      ]}
      related={[
        { label: "Native vs liquid staking", href: "/learn/native-vs-liquid-staking-solana" },
        { label: "mSOL vs JitoSOL", href: "/learn/msol-vs-jitosol" },
        { label: "Solana epochs explained", href: "/learn/solana-staking-epochs-explained" },
        { label: "Real on-chain proof", href: "/proof" },
      ]}
    />
  );
}
