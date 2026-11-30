import type { Metadata } from "next";
import { LearningPage } from "@/components/seo/LearningPage";
import { buildPageMetadata } from "@/lib/seo";

const PATH = "/learn/how-to-buy-mulo";

export const metadata: Metadata = buildPageMetadata({
  title: "How to buy MULO | Non-custodial Solana guide",
  description:
    "A plain walkthrough for buying MULO: check the contract, connect a wallet, read the live quote and fees, then sign the transaction yourself.",
  path: PATH,
  keywords: ["how to buy MULO", "buy MULO Solana", "MULO trading guide", "buy MULO wallet"],
});

export default function HowToBuyMuloPage() {
  return (
    <LearningPage
      eyebrow="Tokens and trading"
      title="How to buy MULO"
      summary="Five steps, no shortcuts. Your wallet signs; the site never holds your funds."
      shortAnswer="Verify the contract, connect a Solana wallet, open the trading terminal, read the live quote and fee disclosure, then approve the transaction in your wallet. If the quote is unavailable, stop — the site will not invent one."
      path={PATH}
      sections={[
        {
          heading: "1. Check the contract first",
          paragraphs: [
            "Before you buy anything, open the /verify page and copy the official mint address. Compare it with what your wallet or explorer shows after the trade. A token name or symbol alone is not proof.",
            "The same page links to independent chart and security tools. Those links are plain URLs with no referral or tracking parameters — they are tools, not endorsements.",
          ],
        },
        {
          heading: "2. Connect a wallet you control",
          paragraphs: [
            "Use a Solana wallet such as Phantom or Solflare. Connecting only shares a public address; it does not give the website access to your funds.",
            "Never type a seed phrase into a website. The site will only ever ask your wallet to sign a transaction or a message.",
          ],
        },
        {
          heading: "3. Read the live quote",
          paragraphs: [
            "The server prepares a fresh quote for the amount you enter. It shows the expected output, the price impact, the minimum you will receive and how fresh the quote is.",
            "Before the server returns a transaction it verifies the network, the program and that the market exists and is active. If any check fails, trading is disabled and the site says why instead of showing a fake price.",
          ],
        },
        {
          heading: "4. Understand the fee",
          paragraphs: [
            "Any partner fee is configured on the server and disclosed before you sign. The default is zero until the operator chooses to enable one. Network fees are separate and go to Solana, not to MuloCoin.",
            "You approve the exact amount in your wallet. Nothing is deducted later by the website.",
          ],
        },
        {
          heading: "5. Sign and verify",
          paragraphs: [
            "The wallet signs the transaction — the server never has your key. After confirmation, check the signature in a Solana explorer and confirm the token arrived in your wallet.",
          ],
          bullets: [
            "Contract address checked on /verify.",
            "Quote and fee read before signing.",
            "Signature checked in an explorer after the trade.",
          ],
        },
      ]}
      faqs={[
        {
          question: "Does the website take custody of my SOL?",
          answer:
            "No. The server prepares an unsigned transaction and your wallet signs it. MuloCoin never holds your funds or your keys.",
        },
        {
          question: "Why can trading be disabled?",
          answer:
            "Trading is gated on live mainnet verification. If the RPC, network, program or market checks fail, the site reports tradingEnabled false rather than risking an invalid trade.",
        },
        {
          question: "Can I buy with a credit card here?",
          answer:
            "No. This is a self-custody Solana tool. You need a Solana wallet with SOL. Third-party on-ramps are not provided or endorsed here.",
        },
        {
          question: "Are profits guaranteed?",
          answer:
            "No. Token prices are volatile and no page on this site promises a return.",
        },
      ]}
      related={[
        { label: "What is MuloCoin?", href: "/learn/what-is-mulocoin" },
        { label: "Check a token's safety", href: "/learn/how-to-check-token-safety" },
        { label: "Open the trading terminal", href: "/trade" },
        { label: "Verify the contract", href: "/verify" },
      ]}
    />
  );
}
