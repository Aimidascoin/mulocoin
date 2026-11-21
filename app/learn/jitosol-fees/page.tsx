import type { Metadata } from "next";
import { LearningPage } from "@/components/seo/LearningPage";
import { LiveProviderData } from "@/components/seo/LiveProviderData";
import { buildPageMetadata } from "@/lib/seo";

const PATH = "/learn/jitosol-fees";

export const metadata: Metadata = buildPageMetadata({
  title: "JitoSOL Fees Explained | Real Published Settings",
  description:
    "Understand JitoSOL's published protocol reward fee, instant and delayed exit costs, and MuloCoin's separate disclosed deposit fee. Live settings only — no APY or made-up percentages.",
  path: PATH,
  keywords: [
    "JitoSOL fee",
    "Jito staking fees",
    "JitoSOL withdrawal fee",
    "JitoSOL instant unstake fee",
  ],
});

export default function JitosolFeesPage() {
  return (
    <LearningPage
      eyebrow="Fees and exits"
      title="JitoSOL fees explained"
      summary="Different fees apply at different moments. Here is how to read the published settings instead of a screenshot."
      shortAnswer="JitoSOL has a published protocol reward fee and exit costs that depend on the route you choose. MuloCoin's own deposit fee is separate, disclosed before you sign, and is never charged on withdrawal. The live card above reads the published provider settings."
      path={PATH}
      liveData={<LiveProviderData />}
      sections={[
        {
          heading: "1. The protocol reward fee",
          paragraphs: [
            "A stake pool keeps a share of the rewards it earns. For JitoSOL that share is a published provider setting. It affects the exchange rate over time rather than being billed to you as a separate transaction.",
            "The live card above reads that published setting from the same API used by /staking. We do not hard-code a percentage in this guide, because a setting can change and a stale number would be misleading.",
          ],
        },
        {
          heading: "2. Exit costs depend on the route",
          paragraphs: [
            "An instant exit uses available liquidity and charges for it, usually through a fee band that depends on the size of the exit relative to liquidity. A delayed exit follows the protocol's unstake timing and has its own published fee.",
            "The quote on /staking shows the exact fee and expected SOL output before you approve. Read it each time: rates and available liquidity are live values, not fixed promises.",
          ],
        },
        {
          heading: "3. MuloCoin's fee is separate",
          paragraphs: [
            "MuloCoin charges a disclosed deposit fee, default 0.10% with a hard cap of 1%, added inside the same wallet-signed transaction. It is shown on the deposit screen before you sign, including where it goes.",
            "There is no MuloCoin fee on withdrawal. If a friend referred you, 25% of that existing deposit fee is paid directly to their wallet inside the same transaction — the total fee does not increase, and MuloCoin never holds or pays the referral later.",
          ],
        },
        {
          heading: "4. Network costs are not platform fees",
          paragraphs: [
            "Solana charges a small network fee for every transaction and may require rent for a new token account. Those costs go to the network, not to MuloCoin. They are included in the quote so the number you approve matches what happens.",
          ],
        },
        {
          heading: "5. Reading the whole picture",
          paragraphs: [
            "A fee comparison that ignores exit timing is incomplete. A low reward fee can be offset by an expensive instant exit, and deep liquidity can make a larger exit cheaper.",
          ],
          bullets: [
            "Check the published reward fee in the live card.",
            "Compare instant and delayed exit quotes for your actual amount.",
            "Read the deposit fee disclosure before signing.",
            "Never trust a fee figure with no live source.",
          ],
        },
      ]}
      faqs={[
        {
          question: "Does MuloCoin charge a fee to withdraw JitoSOL?",
          answer:
            "No. MuloCoin charges no withdrawal fee. The provider's own exit cost depends on the route you choose and is shown in the quote before you sign.",
        },
        {
          question: "What is the JitoSOL reward fee?",
          answer:
            "It is a published provider setting read live by the staking dashboard and shown in the card above. We do not print a stale number here.",
        },
        {
          question: "Why do instant exits cost more?",
          answer:
            "They use available liquidity provided by someone else, so the quote includes a fee band for that convenience. A delayed exit follows protocol timing and has different costs.",
        },
        {
          question: "Does a referral increase the fee?",
          answer:
            "No. A referral only reallocates 25% of the already disclosed 0.10% deposit fee to the referrer in the same transaction. The total stays the same.",
        },
        {
          question: "Are network fees included in the quote?",
          answer:
            "Yes. The quote shows network costs and any token account rent alongside the platform fee, so you can read the total before approving.",
        },
      ]}
      related={[
        { label: "mSOL vs JitoSOL", href: "/learn/msol-vs-jitosol" },
        { label: "How to unstake SOL", href: "/learn/how-to-unstake-sol" },
        { label: "Is liquid staking safe?", href: "/learn/is-liquid-staking-safe" },
        { label: "Real on-chain proof", href: "/proof" },
      ]}
    />
  );
}
