import type { Metadata } from "next";
import { LearningPage } from "@/components/seo/LearningPage";
import { buildPageMetadata } from "@/lib/seo";

const PATH = "/learn/pumpfun-graduation-pumpswap";

export const metadata: Metadata = buildPageMetadata({
  title: "Pump.fun graduation and PumpSwap explained",
  description:
    "What graduation means for a pump.fun token, what happens to liquidity, and how the MuloCoin trading route changes automatically.",
  path: PATH,
  keywords: ["pump.fun graduation", "PumpSwap", "bonding curve graduated", "MULO graduation"],
});

export default function GraduationPage() {
  return (
    <LearningPage
      eyebrow="Tokens and trading"
      title="Pump.fun graduation and PumpSwap"
      summary="The moment a bonding curve finishes — and what actually changes."
      shortAnswer="Graduation is the on-chain moment a bonding curve is marked complete. The token then trades in a liquidity pool instead of the curve. The MuloCoin dashboard watches the curve every few seconds and switches its trading route automatically; the wallet still signs every trade."
      path={PATH}
      sections={[
        {
          heading: "1. The curve finishes",
          paragraphs: [
            "The curve account has a completion state. The dashboard reads that state directly from Solana. While it is not complete, the site shows real progress toward the published target and trades through the curve.",
            "Progress is measured from real on-chain reserves. It is not a marketing percentage and it can move in either direction as people buy and sell.",
          ],
        },
        {
          heading: "2. Liquidity moves to a pool",
          paragraphs: [
            "At graduation, the remaining tokens and SOL are deposited into a PumpSwap liquidity pool. In pump.fun's standard launch, that liquidity is burned, meaning the launch team cannot pull it away later.",
            "Always verify the actual pool on-chain after the event. A website description is not proof; the pool account and its owner are.",
          ],
        },
        {
          heading: "3. How this site reacts",
          paragraphs: [
            "A server-side router checks the curve state against the live chain. If it sees a complete curve, it stops using the classic curve path and routes quotes and trades through Jupiter Ultra instead.",
            "The check is cached only for seconds, so the switch happens quickly. If the read fails, trading stays on the old path rather than guessing — and the health endpoint reports the state honestly.",
          ],
          bullets: [
            "No manual switch is needed by a user.",
            "Every trade still requires your wallet signature.",
            "A failed verification disables trading rather than inventing a route.",
          ],
        },
        {
          heading: "4. What graduation changes for rewards",
          paragraphs: [
            "The community points ledger is designed to convert to treasury MULO only after graduation. Until then, redemption stays locked and the page shows the real progress instead of a promise.",
            "Points are a ledger record, not a token, not yield and not an automatic on-chain payout.",
          ],
        },
      ]}
      faqs={[
        {
          question: "Can graduation be predicted exactly?",
          answer:
            "No. The progress figure is a live read, but future buys and sells are unknown. Treat it as current information, not a forecast.",
        },
        {
          question: "Will I need to do anything when it graduates?",
          answer:
            "No action is required for routing — the dashboard switches automatically. You should still verify the new pool address yourself on-chain.",
        },
        {
          question: "Does graduation guarantee the price goes up?",
          answer:
            "No. A pool can trade lower or higher. Graduation only changes where trading happens.",
        },
        {
          question: "Where do I see current progress?",
          answer:
            "The status and trading pages show the live curve read, including SOL raised and the completion percentage, when the RPC is available.",
        },
      ]}
      related={[
        { label: "Bonding curves explained", href: "/learn/solana-bonding-curve-explained" },
        { label: "Rewards and redemption", href: "/rewards" },
        { label: "Live token status", href: "/status" },
        { label: "How to check token safety", href: "/learn/how-to-check-token-safety" },
      ]}
    />
  );
}
