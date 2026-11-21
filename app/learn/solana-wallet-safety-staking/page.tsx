import type { Metadata } from "next";
import { LearningPage } from "@/components/seo/LearningPage";
import { buildPageMetadata } from "@/lib/seo";

const PATH = "/learn/solana-wallet-safety-staking";

export const metadata: Metadata = buildPageMetadata({
  title: "Wallet Safety Before You Stake SOL | MuloCoin Guide",
  description:
    "Practical Solana wallet safety for staking: verify the site, protect your seed phrase, read the approval and keep a fee reserve. No scare tactics and no APY promises.",
  path: PATH,
  keywords: [
    "Solana wallet safety",
    "staking scam prevention",
    "seed phrase safety Solana",
    "safe staking checklist",
  ],
});

export default function WalletSafetyStakingPage() {
  return (
    <LearningPage
      eyebrow="Solana staking safety"
      title="Wallet safety before you stake"
      summary="Most staking losses come from a bad approval or a leaked phrase, not from the protocol. A few checks change the outcome."
      shortAnswer="Check the site address, never share your recovery phrase, read the transaction in your wallet before approving, and leave a small SOL reserve for fees. MuloCoin is non-custodial: it cannot move your funds, but a signature you approve is still yours."
      path={PATH}
      sections={[
        {
          heading: "1. Verify where you are",
          paragraphs: [
            "Fake staking sites copy layouts and logos. Check the address in the browser bar before connecting a wallet, and arrive through a source you trust rather than a search ad or a direct message.",
            "Bookmark the site you use. If someone sends you a link, compare it with your bookmark instead of trusting the message.",
          ],
        },
        {
          heading: "2. The seed phrase never leaves your control",
          paragraphs: [
            "No legitimate staking site will ask for a seed phrase or private key. Not for connection, not for verification, not for support. Anyone asking is trying to take your wallet.",
            "Store the phrase offline and away from screenshots, cloud notes and chat. If you ever typed it into a website, move the funds to a fresh wallet immediately.",
          ],
        },
        {
          heading: "3. Read the approval, not the headline",
          paragraphs: [
            "Your wallet shows the transaction before it is signed. Read the amount, the fee and what is being sent. For a deposit, the quote on the dashboard should match what your wallet displays.",
            "Be careful with unlimited token approvals and with signing messages you do not understand. If the site cannot explain a signature in plain language, decline it.",
          ],
          bullets: [
            "Amount and destination match the quote you read.",
            "Any platform fee is disclosed before signing.",
            "No request for a seed phrase, ever.",
            "No 'support agent' asks you to approve a recovery transaction.",
          ],
        },
        {
          heading: "4. Keep a reserve and plan the exit",
          paragraphs: [
            "Solana transactions cost a small network fee, and a new token account may need rent. Staking your entire balance can leave you unable to pay for the exit. Keep a little SOL spendable.",
            "Decide in advance whether you need an instant or delayed exit. The cost difference is shown in the quote, and it is easier to choose calmly before you need the funds.",
          ],
        },
        {
          heading: "5. What non-custodial means here",
          paragraphs: [
            "MuloCoin prepares transactions; your wallet signs them. The backend has no key that can move your SOL and never holds your tokens. That protects you from custody risk, but it also means an approval you sign is final — the safety check has to happen before you sign.",
          ],
        },
      ]}
      faqs={[
        {
          question: "Will MuloCoin ever ask for my seed phrase?",
          answer:
            "Never. If anyone does, it is not us. Move your funds to a new wallet if you have shared a phrase.",
        },
        {
          question: "Is connecting a wallet the same as signing a transaction?",
          answer:
            "No. Connecting lets the site read your public address. A transaction only happens when you approve it in your wallet.",
        },
        {
          question: "Can MuloCoin reverse a transaction I signed?",
          answer:
            "No. On-chain transactions are final. That is why the quote and wallet approval are shown before you sign.",
        },
        {
          question: "Do I need to keep SOL unstaked?",
          answer:
            "It is wise. You need SOL for network fees and possibly token account rent, including when you exit.",
        },
        {
          question: "How do I verify a site is legitimate?",
          answer:
            "Use a bookmarked address, check the live sources on /proof and /status, and verify claims on an explorer. If a site shows numbers with no source, leave.",
        },
      ]}
      related={[
        { label: "Is staking SOL safe?", href: "/learn/is-staking-sol-safe" },
        { label: "How to stake SOL", href: "/learn/how-to-stake-sol" },
        { label: "How to unstake SOL", href: "/learn/how-to-unstake-sol" },
        { label: "Real on-chain proof", href: "/proof" },
      ]}
    />
  );
}
