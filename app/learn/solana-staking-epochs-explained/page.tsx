import type { Metadata } from "next";
import { LearningPage } from "@/components/seo/LearningPage";
import { buildPageMetadata } from "@/lib/seo";

const PATH = "/learn/solana-staking-epochs-explained";

export const metadata: Metadata = buildPageMetadata({
  title: "Solana Epochs Explained | Staking Timing Without Guesswork",
  description:
    "Understand Solana epochs, stake activation and deactivation, and why exits take time. Read the live timing shown before you sign — no APY promises or invented epoch lengths.",
  path: PATH,
  keywords: [
    "Solana epoch staking",
    "how long to activate stake Solana",
    "Solana staking activation period",
    "unstake epoch timing",
  ],
});

export default function SolanaStakingEpochsPage() {
  return (
    <LearningPage
      eyebrow="Solana staking fundamentals"
      title="Solana epochs and staking timing"
      summary="Staking on Solana works in epochs, not instant bank transfers. Here is what that means for activation, rewards and exits."
      shortAnswer="Solana processes stake state changes at epoch boundaries. A new delegation becomes effective after activation, and a native exit waits for deactivation. Liquid staking tokens can transfer immediately, but the stake underneath still follows epochs. MuloCoin shows the current state rather than promising a duration."
      path={PATH}
      sections={[
        {
          heading: "1. What an epoch actually is",
          paragraphs: [
            "Solana groups its slots into epochs. Stake accounts, validator rewards and the pool exchange rates that liquid staking tokens use are all updated around epoch boundaries. That is why staking is measured in epochs rather than in minutes.",
            "An epoch is not a fixed wall-clock promise. Its real length depends on slot production and network conditions, so any guide that quotes a precise countdown is simplifying. The staking dashboard reads the current on-chain state instead of assuming a duration.",
          ],
        },
        {
          heading: "2. Why new stake does not earn straight away",
          paragraphs: [
            "When you delegate SOL to a validator, the network needs one or more epoch boundaries to activate that delegation. Until activation completes, the stake is not yet earning. The same idea applies when you increase an existing stake.",
            "With liquid staking, you receive a token right away, but the provider still delegates the underlying SOL into stake pools. The token's SOL exchange rate reflects those underlying positions. You can hold or transfer the token before every underlying activation has finished.",
          ],
        },
        {
          heading: "3. Deactivation is the mirror image",
          paragraphs: [
            "Ending a native stake requires deactivation, which also completes at epoch boundaries. Your SOL is not spendable the instant you request it. Plan around that delay instead of treating a stake account like a checking balance.",
            "Liquid staking offers two different exits: an instant route that uses available liquidity, and a delayed route that follows the provider's unstake timing. The instant route costs more because someone is providing liquidity. Both quotes are shown before you sign.",
          ],
        },
        {
          heading: "4. What MuloCoin shows before you sign",
          paragraphs: [
            "The staking page reads the live quote from the chosen provider: exchange rate, expected token amount, network cost, any disclosed deposit fee, and the exit route you selected. For exits it shows the exact fee band and expected SOL output.",
            "Nothing is projected. If a timing or rate cannot be read from the chain or published provider settings, the dashboard says so instead of substituting a guess. You approve every transaction in your own wallet.",
          ],
        },
        {
          heading: "5. Timing mistakes worth avoiding",
          paragraphs: [
            "Do not treat an epoch as a fixed date, do not assume a token balance equals its SOL value, and do not expect an instant exit from a delayed route. Check the quote each time, because rates and available liquidity change.",
          ],
          bullets: [
            "Assuming new stake begins earning the second you delegate.",
            "Expecting native deactivation to finish immediately.",
            "Comparing a token balance with SOL without using the live exchange rate.",
            "Signing an exit before reading the instant-versus-delayed fee.",
          ],
        },
      ]}
      faqs={[
        {
          question: "How long is one Solana epoch?",
          answer:
            "It depends on slot production and network conditions, so we do not quote a fixed countdown. The staking page reads current on-chain state instead of assuming a duration.",
        },
        {
          question: "Why is my new stake not earning yet?",
          answer:
            "A delegation becomes effective only after activation completes at an epoch boundary. Until then the SOL is delegated but not yet earning in the stake account.",
        },
        {
          question: "Does liquid staking skip the epoch wait?",
          answer:
            "No. The token can be transferred immediately, but the underlying stake still follows epochs. Instant exits use available liquidity rather than removing the protocol's timing entirely.",
        },
        {
          question: "Can I cancel a deactivation?",
          answer:
            "That depends on the provider and the state of the request. Check the live position on /staking before acting; do not assume a pending exit can be reversed.",
        },
        {
          question: "Where do the timing numbers come from?",
          answer:
            "From on-chain stake state and the provider settings the dashboard reads live. MuloCoin does not invent epoch lengths or projected reward dates.",
        },
      ]}
      related={[
        { label: "How to stake SOL", href: "/learn/how-to-stake-sol" },
        { label: "How to unstake SOL", href: "/learn/how-to-unstake-sol" },
        { label: "Staking rewards explained", href: "/learn/solana-staking-rewards-explained" },
        { label: "Real on-chain proof", href: "/proof" },
      ]}
    />
  );
}
