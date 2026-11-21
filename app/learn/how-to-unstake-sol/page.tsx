import type { Metadata } from "next";
import { LearningPage } from "@/components/seo/LearningPage";
import { LiveProviderData } from "@/components/seo/LiveProviderData";
import { buildPageMetadata } from "@/lib/seo";

const PATH = "/learn/how-to-unstake-sol";

export const metadata: Metadata = buildPageMetadata({
  title: "How to Unstake SOL | Instant vs Delayed Exit Guide",
  description:
    "Learn how to unstake SOL and liquid staking tokens: instant versus delayed exits, what the quote shows, and why your wallet must sign the exit. No withdrawal fee from MuloCoin.",
  path: PATH,
  keywords: [
    "how to unstake SOL",
    "unstake JitoSOL",
    "unstake mSOL",
    "Solana instant unstake vs delayed",
  ],
});

export default function HowToUnstakeSolPage() {
  return (
    <LearningPage
      eyebrow="Solana staking exits"
      title="How to unstake SOL"
      summary="Exiting is a transaction of its own. Here is how to read the two routes and what you sign."
      shortAnswer="Choose an instant exit that uses available liquidity, or a delayed exit that follows the protocol's timing. Read the fee and expected SOL output, then approve the transaction in your own wallet. MuloCoin never charges a withdrawal fee and never moves your funds without your signature."
      path={PATH}
      liveData={<LiveProviderData />}
      sections={[
        {
          heading: "1. Know what you are exiting",
          paragraphs: [
            "A native stake has to be deactivated at epoch boundaries before the SOL is spendable. A liquid staking token is a token you can sell or redeem through a provider route. The exit quote is different for each, so identify the position first.",
            "Check the position on /staking. It reads the live token balance and the on-chain SOL equivalent, so you can see what you actually hold rather than a saved note.",
          ],
        },
        {
          heading: "2. Instant versus delayed",
          paragraphs: [
            "An instant route uses available liquidity to return SOL quickly and charges for that convenience. A delayed route follows the provider's unstake timing and usually costs less. Neither is universally better; the right one depends on how soon you need the SOL and how large the position is.",
            "The live card above shows published liquidity labels and exit settings. The quote on /staking shows your actual fee and expected output before you sign.",
          ],
        },
        {
          heading: "3. Read the quote line by line",
          paragraphs: [
            "Look at the amount being exited, the fee for the chosen route, the expected SOL output and the network cost. If any of those are missing, do not sign. A quote is a measurement of the current state, not a guarantee of a future price.",
          ],
          bullets: [
            "Compare instant and delayed fees for your exact amount.",
            "Check the expected SOL output, not just the token balance.",
            "Confirm there is no MuloCoin withdrawal fee — there isn't one.",
            "Keep a small SOL reserve for the network fee.",
          ],
        },
        {
          heading: "4. Approve in your wallet",
          paragraphs: [
            "MuloCoin prepares the exit transaction and sends it to your wallet. Nothing is submitted until you approve it, and the resulting SOL returns to your wallet. There is no custody step and no backend key that can move your tokens.",
          ],
        },
        {
          heading: "5. After the exit",
          paragraphs: [
            "A delayed exit can take time to settle. Check the position again after the transaction and keep the signature for your own records. The dashboard refreshes from the chain while the page is open.",
          ],
        },
      ]}
      faqs={[
        {
          question: "How fast is an instant unstake?",
          answer:
            "It returns SOL using available liquidity, so it is much faster than a delayed route. The exact timing and cost are shown in the quote before you sign.",
        },
        {
          question: "Does MuloCoin charge to unstake?",
          answer:
            "No. MuloCoin charges no withdrawal fee. Provider exit fees and Solana network fees are separate and are shown in the quote.",
        },
        {
          question: "Can I unstake native SOL instantly?",
          answer:
            "Native staking requires deactivation over epoch boundaries. The instant route applies to liquid staking tokens where the provider offers that liquidity.",
        },
        {
          question: "Why did I receive less SOL than the pool rate suggested?",
          answer:
            "The pool exchange rate values the token; the exit route can charge a fee or execute at a different market price. Compare the quote with the live rate before signing.",
        },
        {
          question: "Where is my exit transaction recorded?",
          answer:
            "On Solana, signed by your wallet. Keep the signature; you can open it in an explorer, and verified deposits are also shown on /proof.",
        },
      ]}
      related={[
        { label: "Solana epochs explained", href: "/learn/solana-staking-epochs-explained" },
        { label: "JitoSOL fees", href: "/learn/jitosol-fees" },
        { label: "How to stake SOL", href: "/learn/how-to-stake-sol" },
        { label: "Real on-chain proof", href: "/proof" },
      ]}
    />
  );
}
