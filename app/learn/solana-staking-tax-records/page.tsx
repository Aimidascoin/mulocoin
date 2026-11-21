import type { Metadata } from "next";
import { LearningPage } from "@/components/seo/LearningPage";
import { buildPageMetadata } from "@/lib/seo";

const PATH = "/learn/solana-staking-tax-records";

export const metadata: Metadata = buildPageMetadata({
  title: "Staking Records and Taxes | What to Keep for Solana SOL",
  description:
    "Which real records to keep for SOL staking: deposit signatures, dates, amounts, rewards and exits. Tax rules vary by jurisdiction — this is a record-keeping guide, not tax advice.",
  path: PATH,
  keywords: [
    "Solana staking taxes",
    "staking records to keep",
    "SOL staking tax records",
    "crypto staking record keeping",
  ],
});

export default function StakingTaxRecordsPage() {
  return (
    <LearningPage
      eyebrow="Staking records"
      title="Staking records and taxes"
      summary="Rules differ by country and situation. What we can do is show you which real records to keep and where to find them."
      shortAnswer="Tax treatment of staking depends on your jurisdiction and circumstances, and this guide is not tax advice. Keep the transaction signature, date, SOL amount, tokens received, exchange rate at the time, and exit details. MuloCoin shows these from real signed transactions and live balances, never from a projection."
      path={PATH}
      sections={[
        {
          heading: "1. This is not tax advice",
          paragraphs: [
            "Whether staking rewards are income, capital gains or something else depends on where you live and on your own situation. We cannot tell you which rule applies, and we will not invent a number to plug into a form.",
            "Ask a qualified professional in your jurisdiction. This page only helps you collect the facts they would need.",
          ],
        },
        {
          heading: "2. Records worth keeping for each deposit",
          paragraphs: [
            "Every deposit is a signed Solana transaction. The useful facts are the date and time, the wallet address, the SOL amount, the provider, the token amount received, the exchange rate used, and any disclosed fee.",
            "Keep the transaction signature. It is the proof that links all of those facts to your wallet, and it can be opened in an explorer at any time.",
          ],
          bullets: [
            "Transaction signature and explorer link.",
            "Date, wallet address and provider.",
            "SOL deposited and tokens received.",
            "Exchange rate and fee shown in the quote.",
          ],
        },
        {
          heading: "3. Rewards are measured, not projected",
          paragraphs: [
            "Native rewards are paid per epoch into a stake account. With liquid staking, rewards mainly appear as a change in the token's SOL exchange rate. In both cases the reward is a real on-chain event or a real rate change — not an APY estimate.",
            "MuloCoin shows personal growth only after real deposits and live balances exist. It does not show a projected yearly figure that could be mistaken for a recorded amount.",
          ],
        },
        {
          heading: "4. Exits and fees",
          paragraphs: [
            "Record the exit signature, date, SOL received, token amount exited, and the exit fee charged by the chosen route. Note separately any MuloCoin deposit fee, which is disclosed on deposits only, and Solana network fees.",
            "If a friend referred a deposit, the referral share is inside the same signed transaction and visible in its memo. It reallocates part of the existing fee; it does not add a new charge.",
          ],
        },
        {
          heading: "5. Where to find the facts",
          paragraphs: [
            "The staking page reads live positions and shows recent verified deposits. The proof page publishes real on-chain deposits and live SOL values with explorer links, and it never substitutes a failed read with a zero.",
            "Together those pages give you the raw, sourceable facts. Keep your own export as well, because a website can change and your records should not depend on it.",
          ],
        },
      ]}
      faqs={[
        {
          question: "Are staking rewards taxable where I live?",
          answer:
            "It depends on your jurisdiction and circumstances. Ask a qualified local professional; this guide does not give tax advice.",
        },
        {
          question: "What single record matters most?",
          answer:
            "The transaction signature. It links the date, amounts and wallet to an immutable on-chain transaction you can open in an explorer.",
        },
        {
          question: "Does MuloCoin show projected annual rewards?",
          answer:
            "No. An APY is a forecast, not a record. MuloCoin shows measured rates and personal growth from real deposits and live balances.",
        },
        {
          question: "How do I record a liquid staking reward?",
          answer:
            "Compare the token's SOL exchange rate at the relevant times and keep the on-chain source. Native rewards appear as credits to the stake account.",
        },
        {
          question: "Where can I verify deposit facts?",
          answer:
            "On /proof, which reconstructs deposits from signed transactions and links each one to an explorer. Failed reads are marked unavailable, never shown as zero.",
        },
      ]}
      related={[
        { label: "Staking rewards explained", href: "/learn/solana-staking-rewards-explained" },
        { label: "How to unstake SOL", href: "/learn/how-to-unstake-sol" },
        { label: "Real on-chain proof", href: "/proof" },
      ]}
    />
  );
}
