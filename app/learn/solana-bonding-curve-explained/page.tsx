import type { Metadata } from "next";
import { LearningPage } from "@/components/seo/LearningPage";
import { buildPageMetadata } from "@/lib/seo";

const PATH = "/learn/solana-bonding-curve-explained";

export const metadata: Metadata = buildPageMetadata({
  title: "Solana bonding curves explained | Pump.fun basics",
  description:
    "How a bonding curve prices a new Solana token, what the real progress figure means, and why the price changes with every trade.",
  path: PATH,
  keywords: ["bonding curve Solana", "pump.fun bonding curve", "how bonding curves work", "MULO bonding curve"],
});

export default function BondingCurvePage() {
  return (
    <LearningPage
      eyebrow="Tokens and trading"
      title="Solana bonding curves explained"
      summary="A simple explanation of the pricing mechanism behind a new token launch."
      shortAnswer="A bonding curve is a rule written into a smart contract: the price rises as more tokens are bought and falls as they are sold. The MuloCoin dashboard reads the curve's real reserves from Solana and shows genuine progress toward graduation."
      path={PATH}
      sections={[
        {
          heading: "1. A price rule, not a order book",
          paragraphs: [
            "On a normal exchange, buyers and sellers post prices. On a bonding curve, the contract is the seller. The price is calculated from reserves inside the curve account, so every trade moves it in a predictable direction.",
            "This is why the quote you see changes with the amount you enter — the price impact is part of the rule, not a hidden fee.",
          ],
        },
        {
          heading: "2. Real reserves and virtual reserves",
          paragraphs: [
            "A pump.fun curve keeps both virtual and real Solana reserves. The virtual values set the starting price; the real values record the SOL actually held. The dashboard's progress figure uses the real value against the published target, clamped between 0 and 100 percent.",
            "Because it is a live on-chain read, the percentage can move at any time. The site never stores a cached percentage and presents it as current.",
          ],
        },
        {
          heading: "3. What 'complete' means",
          paragraphs: [
            "When the curve reaches its target, it is marked complete on-chain. Trading through the classic curve is then disabled and the token moves to a liquidity pool. The next guide explains that step.",
          ],
        },
        {
          heading: "4. What to check before trading",
          bullets: [
            "Look at the live contract address, not just the token name.",
            "Read the quote: expected output, price impact and minimum received.",
            "Check that the server reports tradingEnabled true.",
            "Remember that a curve can be copied — verify the mint every time.",
          ],
          paragraphs: [
            "None of these checks predict the price. They only make sure you are trading the contract you think you are, with a quote you actually read.",
          ],
        },
      ]}
      faqs={[
        {
          question: "Is the progress percentage an estimate?",
          answer:
            "No. It is computed from the real SOL reserve in the on-chain curve account divided by the configured target, then clamped to 0–100%.",
        },
        {
          question: "Does a bonding curve guarantee liquidity?",
          answer:
            "Not by itself. Liquidity depends on the protocol's graduation mechanism. Read the graduation guide and check the pool yourself after migration.",
        },
        {
          question: "Can the price go down?",
          answer:
            "Yes. Sells move the price the other way. No price direction is guaranteed on this or any other token page.",
        },
      ]}
      related={[
        { label: "Graduation and PumpSwap", href: "/learn/pumpfun-graduation-pumpswap" },
        { label: "How to buy MULO", href: "/learn/how-to-buy-mulo" },
        { label: "Live token status", href: "/status" },
        { label: "How to check token safety", href: "/learn/how-to-check-token-safety" },
      ]}
    />
  );
}
