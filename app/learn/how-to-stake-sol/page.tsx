import type { Metadata } from "next";
import { LearningPage } from "@/components/seo/LearningPage";
import { LiveProviderData } from "@/components/seo/LiveProviderData";
import { buildPageMetadata } from "@/lib/seo";

const PATH = "/learn/how-to-stake-sol";

export const metadata: Metadata = buildPageMetadata({
  title: "How to Stake SOL | Non-Custodial Solana Staking Guide",
  description:
    "Learn how to stake SOL on Solana: connect a wallet, choose native or liquid staking, review the live quote, and sign the transaction yourself. No APY projections.",
  path: PATH,
  keywords: [
    "how to stake SOL",
    "stake Solana non-custodial",
    "SOL staking guide",
    "mSOL JitoSOL staking",
  ],
});

export default function HowToStakeSolPage() {
  return (
    <LearningPage
      eyebrow="Solana staking guide"
      title="How to stake SOL"
      summary="A plain guide to staking SOL without giving up control of your wallet. Read the live quote, understand what you sign, and know how to exit."
      shortAnswer="Connect a Solana wallet, choose native or liquid staking, review the exact transaction, and sign it in your wallet. MuloCoin never holds your SOL and its backend cannot move your funds."
      path={PATH}
      liveData={<LiveProviderData />}
      sections={[
        {
          heading: "1. Decide what kind of staking you want",
          paragraphs: [
            "Native staking delegates SOL to a validator. You keep a stake account tied to your wallet, and rewards are paid into that stake account each epoch. You choose the validator and you manage activation and deactivation delays yourself.",
            "Liquid staking sends SOL to a stake pool and gives you a token back, such as mSOL from Marinade or JitoSOL from Jito. The token represents staked SOL and its exchange rate to SOL changes as the underlying stake earns rewards. The token can also be held, transferred, or used in supported Solana apps.",
          ],
        },
        {
          heading: "2. Prepare your wallet",
          paragraphs: [
            "Use a Solana wallet you control, such as Phantom or Solflare, with enough SOL for the amount you want to stake plus network fees. Never paste a seed phrase into a website, chat, or support form. A legitimate staking site will ask your wallet to approve a transaction, not to reveal your recovery phrase.",
          ],
          bullets: [
            "Check that the site address is correct before connecting.",
            "Leave a small SOL reserve for transaction fees and, if needed, token account rent.",
            "Expect a wait when activating or deactivating native stake; Solana works in epochs, not instant bank transfers.",
          ],
        },
        {
          heading: "3. Stake through the MuloCoin dashboard",
          paragraphs: [
            "Open the staking page and connect your wallet. Choose the available provider, enter the amount, and read the quote before you approve anything. The quote shows the live exchange rate, the estimated liquid staking token amount, network costs, and any disclosed deposit fee.",
          ],
          bullets: [
            "Open /staking and connect your own wallet.",
            "Choose a liquid staking provider, or a native route when one is available.",
            "Enter the SOL amount and read the live quote line by line.",
            "Approve the transaction in your wallet. Nothing is submitted without your signature.",
            "Track the position on /staking, which refreshes from the chain while the page is open.",
            "To exit, choose an instant or delayed route and sign that transaction too.",
          ],
        },
        {
          heading: "4. What your wallet actually signs",
          paragraphs: [
            "For liquid staking, the transaction deposits SOL into the provider's on-chain program and returns the liquid staking token to your wallet. If a platform deposit fee is enabled, that fee is a separate transfer inside the same wallet-signed transaction and is shown before you approve. There is no platform fee on withdrawals.",
            "MuloCoin builds the transaction and sends it to your wallet for signing. It does not hold your SOL, does not custody your tokens, and has no backend key that can move your funds. If you decline the signature, nothing happens.",
          ],
        },
        {
          heading: "5. Common mistakes to avoid",
          paragraphs: [
            "Do not send SOL to a random validator address you found in a search result. Do not assume a token balance is the same as its SOL value; use the live exchange rate. Do not trust a screenshot of an APY. If a page cannot show a live source and a clear quote, close it.",
          ],
          bullets: [
            "Confusing a liquid staking token with plain SOL.",
            "Approving a transaction without reading the fee and output amount.",
            "Using an exchange-hosted wallet where you do not control the signing key.",
            "Expecting an instant exit when the chosen route is delayed.",
          ],
        },
      ]}
      faqs={[
        {
          question: "Do I need to lock my SOL to stake?",
          answer:
            "Native staking has activation and deactivation epochs, so there is a wait. Liquid staking keeps the underlying SOL staked but gives you a token you can transfer or use in supported apps. Exit routes still have their own timing and fees.",
        },
        {
          question: "Does MuloCoin stake SOL for me?",
          answer:
            "No. MuloCoin is non-custodial. It prepares a transaction, your wallet signs it, and your wallet keeps the resulting stake account or liquid staking token.",
        },
        {
          question: "Is there a minimum amount?",
          answer:
            "Minimums depend on the provider and on network costs such as token account rent. The staking page reads the current minimum from the adapter and shows it before you sign; this guide does not invent a threshold.",
        },
        {
          question: "When will I see rewards?",
          answer:
            "Native rewards are paid per epoch. With liquid staking, rewards mainly show up as a change in the exchange rate between the token and SOL. MuloCoin additionally shows personal growth only after real deposits and daily snapshots exist.",
        },
        {
          question: "Can I unstake whenever I want?",
          answer:
            "You can usually choose an instant or a delayed exit. Instant routes use available liquidity and may charge a higher fee; delayed routes follow the protocol's unstake timing. The exact quote is shown before you sign.",
        },
      ]}
      related={[
        { label: "Native vs liquid staking", href: "/learn/native-vs-liquid-staking-solana" },
        { label: "mSOL vs JitoSOL", href: "/learn/msol-vs-jitosol" },
        { label: "Is staking SOL safe?", href: "/learn/is-staking-sol-safe" },
        { label: "Full FAQ", href: "/faq" },
        { label: "Real on-chain proof", href: "/proof" },
      ]}
    />
  );
}
