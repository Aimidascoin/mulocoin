import type { Metadata } from "next";
import { LearningPage } from "@/components/seo/LearningPage";
import { buildPageMetadata } from "@/lib/seo";

const PATH = "/learn/how-to-check-token-safety";

export const metadata: Metadata = buildPageMetadata({
  title: "How to check a Solana token's safety",
  description:
    "A practical checklist for checking a Solana token: the contract, mint and freeze authority, liquidity, holders, independent tools and honest limits.",
  path: PATH,
  keywords: ["check Solana token safety", "is a token safe", "mint authority revoked", "rug check Solana"],
});

export default function TokenSafetyPage() {
  return (
    <LearningPage
      eyebrow="Safety"
      title="How to check a Solana token's safety"
      summary="No score can make a token safe. These are the checks that actually tell you something."
      shortAnswer="Start from the exact contract address, check whether mint and freeze authority are disabled, look at liquidity and holder concentration, then cross-check with independent tools. Treat every score as one opinion — never as proof."
      path={PATH}
      sections={[
        {
          heading: "1. Start with the contract, never the name",
          paragraphs: [
            "Token names and symbols can be copied. Copy the mint address from the project's own verification page and paste it into a Solana explorer. Check that the address matches everywhere you look.",
            "If a link, DM or search result gives you a different address, assume it is a copycat until proven otherwise.",
          ],
        },
        {
          heading: "2. Check what the creator can still do",
          paragraphs: [
            "Look at the mint authority and freeze authority. If they are still active, the issuer can change supply or freeze accounts. If they are disabled, that particular risk is removed.",
            "These are on-chain facts, not opinions from a chart website. Read them from the account data or an explorer that shows the raw fields.",
          ],
        },
        {
          heading: "3. Look at liquidity and holders",
          paragraphs: [
            "Ask where the liquidity lives, whether it is locked or burned, and how concentrated the top holders are. A small number of wallets holding most of the supply is a real risk, whatever a score says.",
            "Liquidity can move at any time. A snapshot from last week is not current information.",
          ],
        },
        {
          heading: "4. Use independent tools, not endorsements",
          paragraphs: [
            "The /verify page links to independent chart and security tools. They are useful because they are separate sources — but they are not audits, endorsements or paid listings, and their scores use different methods.",
          ],
          bullets: [
            "Check the contract in at least two independent explorers.",
            "Compare scores instead of trusting a single number.",
            "Never click tracking or referral parameters someone sends you.",
            "Remember that an anonymous team cannot be verified by a chart.",
          ],
        },
        {
          heading: "5. Know the limits",
          paragraphs: [
            "A website can publish its contract, its fees and its failures honestly. That is useful, but it is not a security audit and it does not remove market risk.",
            "If any page asks for a seed phrase or promises guaranteed profit, leave.",
          ],
        },
      ]}
      faqs={[
        {
          question: "Is a high security score enough?",
          answer:
            "No. Scores are automated opinions with different methods. Use them as one input alongside the raw on-chain facts.",
        },
        {
          question: "What does 'liquidity burned' mean?",
          answer:
            "It means the liquidity tokens were sent to an unusable address, so the launch team cannot withdraw that liquidity. Verify it on-chain rather than trusting a screenshot.",
        },
        {
          question: "Does MuloCoin have a formal audit?",
          answer:
            "No. The FAQ states this openly. Non-custodial design reduces one class of risk but is not an audit.",
        },
        {
          question: "Can this checklist make a trade safe?",
          answer:
            "No. It helps you avoid obvious mistakes and copycats. Price risk and project risk remain.",
        },
      ]}
      related={[
        { label: "Verify MULO yourself", href: "/verify" },
        { label: "What is MuloCoin?", href: "/learn/what-is-mulocoin" },
        { label: "How to buy MULO", href: "/learn/how-to-buy-mulo" },
        { label: "Risk disclosure", href: "/risk-disclosure" },
      ]}
    />
  );
}
