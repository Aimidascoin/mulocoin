import type { Metadata } from "next";
import { LearningPage } from "@/components/seo/LearningPage";
import { LiveProviderData } from "@/components/seo/LiveProviderData";
import { buildPageMetadata } from "@/lib/seo";

const PATH = "/learn/is-staking-sol-safe";

export const metadata: Metadata = buildPageMetadata({
  title: "Is Staking SOL Safe? Custody, Risks and Exits",
  description:
    "A honest look at Solana staking risk: custody, validators, liquid staking contracts, liquidity, and withdrawal timing. No guarantees and no APY projections.",
  path: PATH,
  keywords: [
    "is staking SOL safe",
    "Solana staking risk",
    "liquid staking risk",
    "non-custodial SOL staking",
  ],
});

export default function IsStakingSolSafePage() {
  return (
    <LearningPage
      eyebrow="Risk and safety"
      title="Is staking SOL safe?"
      summary="Staking is not risk-free. The honest answer depends on custody, validators, provider contracts, liquidity, and how you exit."
      shortAnswer="Non-custodial staking reduces custody risk because only your wallet signs the transaction, but it does not remove validator, provider, liquidity, or price risk. Native staking and liquid staking have different risk stacks."
      path={PATH}
      liveData={<LiveProviderData />}
      sections={[
        {
          heading: "1. Custody risk starts with your wallet",
          paragraphs: [
            "A non-custodial site never holds your SOL. It can prepare a transaction, but your wallet approves it and the resulting stake account or liquid staking token belongs to your wallet. That removes the risk of a website freezing your balance or moving funds without you.",
            "It also means the responsibility stays with you. Check the site address, read the transaction, and never share a seed phrase. Anyone asking for your recovery phrase to fix a stake is not legitimate.",
          ],
        },
        {
          heading: "2. Native staking risks",
          paragraphs: [
            "Native staking depends on validator performance and commission. A validator with poor uptime can earn fewer rewards for its delegators. Activation and deactivation are not instant, so your SOL may be temporarily unavailable while epochs pass.",
            "Solana does not use the same slashing model as some other proof-of-stake chains, but that does not make staking risk-free. Validator behavior, network conditions, and poor operational choices still affect outcomes.",
          ],
        },
        {
          heading: "3. Liquid staking risks",
          paragraphs: [
            "Liquid staking adds a provider and smart contracts between you and the stake. The pool's programs, validator set, fee settings, and exit liquidity all matter. A token can also trade in the market at a price different from its on-chain exchange rate.",
            "That is why the live rate and published fee settings deserve more attention than a marketing APY. The card above reads those settings from the same mainnet API that powers the staking dashboard.",
          ],
        },
        {
          heading: "4. Market and liquidity risk",
          paragraphs: [
            "Staking does not protect you from SOL's market price moving. If SOL falls, the value of your staked position and liquid staking token falls with it. A liquid staking token can also become harder to exit during stressed market conditions.",
            "Instant exits usually use available liquidity and may cost more. Delayed exits follow the protocol's timing and can leave you exposed to price movement while you wait.",
          ],
        },
        {
          heading: "5. A practical safety checklist",
          paragraphs: [
            "There is no way to make staking completely risk-free, but these checks remove many common ways people lose money.",
          ],
          bullets: [
            "Use a wallet you control and keep your seed phrase offline.",
            "Verify the site URL and the provider token mint before depositing.",
            "Read the live quote: amount in, token out, fees, and exit route.",
            "Start with an amount you can afford to leave staked through exit delays.",
            "Check /status for data sources and /staking for your real position.",
            "Treat any guaranteed return or APY screenshot as a red flag.",
          ],
        },
      ]}
      faqs={[
        {
          question: "Can I lose all my SOL by staking?",
          answer:
            "Staking is not insured, and the market price of SOL can fall sharply. Native staking also depends on validator performance; liquid staking adds provider and smart-contract risk. A total loss is not the normal outcome, but it is not honest to call staking risk-free.",
        },
        {
          question: "Does Solana slash validators?",
          answer:
            "Solana does not use the same slashing model as some other chains, but bad validator performance, commission choices, and network conditions can still reduce rewards and affect exit timing.",
        },
        {
          question: "Does MuloCoin hold my keys or funds?",
          answer:
            "No. MuloCoin is non-custodial. Your wallet signs every transaction, and the backend has no key that can move your SOL or liquid staking tokens.",
        },
        {
          question: "Are staking returns guaranteed?",
          answer:
            "No. Rewards depend on protocol conditions, validator performance, provider fees, and exit timing. MuloCoin does not show APY projections or promise a return.",
        },
        {
          question: "How can I verify the live data myself?",
          answer:
            "Use the Data Status page for source details and the staking dashboard for live pool rates and your own position. Each number should have a clear source and a timestamp.",
        },
      ]}
      related={[
        { label: "How to stake SOL", href: "/learn/how-to-stake-sol" },
        { label: "Native vs liquid staking", href: "/learn/native-vs-liquid-staking-solana" },
        { label: "Staking rewards explained", href: "/learn/solana-staking-rewards-explained" },
        { label: "Data status", href: "/status" },
        { label: "Real on-chain proof", href: "/proof" },
      ]}
    />
  );
}
