import type { Metadata } from "next";
import { LearningPage } from "@/components/seo/LearningPage";
import { buildPageMetadata } from "@/lib/seo";

const PATH = "/learn/what-is-mulocoin";

export const metadata: Metadata = buildPageMetadata({
  title: "What is MuloCoin? | MULO on Solana",
  description:
    "MuloCoin (MULO) is a community token on Solana with a public dashboard. Read what is verifiable on-chain, what the site does, and what it does not claim.",
  path: PATH,
  keywords: ["what is MuloCoin", "MULO token", "MuloCoin Solana", "MULO contract"],
});

export default function WhatIsMuloCoinPage() {
  return (
    <LearningPage
      eyebrow="Tokens and trading"
      title="What is MuloCoin?"
      summary="A short, honest description of MULO, its Solana contract and the website built around it."
      shortAnswer="MuloCoin (MULO) is a community-driven token on Solana Mainnet Beta. This website is a dashboard: it reads real on-chain data, shows the token's progress and lets you trade or stake without ever taking custody of your funds."
      path={PATH}
      sections={[
        {
          heading: "1. The token",
          paragraphs: [
            "MULO is a SPL token on Solana. Its contract address is published on the verification page and used throughout the site, so you can check it yourself in a block explorer rather than trusting a name or a logo.",
            "It began on a pump.fun bonding curve. The dashboard reads that curve directly from the chain and shows the real SOL raised and the real progress toward graduation — never a rounded or invented figure.",
          ],
        },
        {
          heading: "2. The website",
          paragraphs: [
            "The dashboard brings together price data from Jupiter, on-chain reads through a Solana RPC, a trading terminal, staking tools, a portfolio view and a rewards ledger.",
            "Every figure comes from a real source. When a source is unavailable, the page says so — it does not show a plausible-looking zero or a demo number.",
          ],
          bullets: [
            "Trade: quotes and transactions are prepared on the server and signed by your wallet.",
            "Stake: native validator staking and liquid staking (mSOL and JitoSOL).",
            "Verify: independent third-party tools linked without referral or tracking parameters.",
          ],
        },
        {
          heading: "3. What is not claimed",
          paragraphs: [
            "There is no formal smart-contract audit, no named public team and no claim of SEC or CFTC registration. These facts are stated plainly in the FAQ, not hidden.",
            "The project is non-custodial: the server never holds a private key and never signs for you. Any page that asks for a seed phrase is not this website.",
          ],
        },
        {
          heading: "4. Why the dashboard exists",
          paragraphs: [
            "A token page is easy to copy. A dashboard that publishes its contract, its fee rules, its live data sources and its failures is much harder to fake. That transparency is the point.",
          ],
        },
      ]}
      faqs={[
        {
          question: "What is the MULO contract address?",
          answer:
            "The canonical mint is published on the /verify page. Copy it from there and check it in a Solana explorer — do not take an address from a social media reply.",
        },
        {
          question: "Does MuloCoin hold my funds?",
          answer:
            "No. Trading and staking transactions are prepared by the server but signed by your wallet. MuloCoin never takes custody of your SOL or tokens.",
        },
        {
          question: "Is MULO audited?",
          answer:
            "No formal audit has been completed. The site says so openly. Do not treat any dashboard score as a guarantee of safety.",
        },
        {
          question: "Is this financial advice?",
          answer:
            "No. The site explains how things work and shows real data. It does not tell you what to buy or promise any return.",
        },
      ]}
      related={[
        { label: "How to buy MULO", href: "/learn/how-to-buy-mulo" },
        { label: "Verify the token yourself", href: "/verify" },
        { label: "Live token status", href: "/status" },
        { label: "Read the FAQ", href: "/faq" },
      ]}
    />
  );
}
