import type { Metadata } from "next";
import { LearningPage } from "@/components/seo/LearningPage";
import { LiveProviderData } from "@/components/seo/LiveProviderData";
import { buildPageMetadata } from "@/lib/seo";

const PATH = "/learn/msol-vs-jitosol";

export const metadata: Metadata = buildPageMetadata({
  title: "mSOL vs JitoSOL | Real On-Chain Solana Comparison",
  description:
    "Compare mSOL and JitoSOL using live mainnet pool exchange rates and published provider settings. No APY guesses, no simulated gains, and no fabricated numbers.",
  path: PATH,
  keywords: [
    "mSOL vs JitoSOL",
    "Marinade vs Jito",
    "mSOL JitoSOL comparison",
    "Solana liquid staking tokens",
  ],
});

export default function MsolVsJitosolPage() {
  return (
    <LearningPage
      eyebrow="Liquid staking comparison"
      title="mSOL vs JitoSOL"
      summary="Two liquid staking tokens, two different providers. Here is how to compare them using live mainnet data instead of an APY screenshot."
      shortAnswer="mSOL is Marinade's liquid staking token and JitoSOL is Jito's. Both represent staked SOL, but they differ in provider fees, exit routes, and liquidity depth. Compare the live exchange rate and published settings before you sign anything."
      path={PATH}
      liveData={<LiveProviderData />}
      sections={[
        {
          heading: "1. What each token represents",
          paragraphs: [
            "mSOL is issued by Marinade Finance. When you deposit SOL, you receive mSOL representing your claim on the underlying staked SOL. JitoSOL is issued by Jito and follows the same basic idea: you deposit SOL and receive a token whose SOL exchange rate reflects the staked pool.",
            "Neither token is plain SOL. Both are Solana tokens with their own mint addresses, and their value in SOL is read from the pool's exchange rate. The market price of the token can also differ from that rate, depending on where and how it trades.",
          ],
        },
        {
          heading: "2. Compare the exchange rate, not a promise",
          paragraphs: [
            "The useful number is SOL per token, calculated from the on-chain stake pool account as totalLamports divided by poolTokenSupply. That rate can rise as the underlying stake earns rewards. It is a measured value, not a forecast.",
            "MuloCoin does not show an APY for either token. An APY would require assumptions about future rewards, fees, and validator performance, and those assumptions are exactly what makes comparison charts misleading.",
          ],
        },
        {
          heading: "3. Fees and exit routes matter",
          paragraphs: [
            "Protocol reward fees, delayed withdrawal fees, and instant exit fee bands affect what you actually receive. The live card above reads the published provider settings from the same API used by the staking dashboard. Both providers offer an instant route and a delayed route through MuloCoin; the quote shows the exact cost before you sign.",
            "MuloCoin's own deposit fee is separate, disclosed in the deposit quote, and charged on deposits only. There is no MuloCoin withdrawal fee.",
          ],
        },
        {
          heading: "4. Liquidity and what you can do with the token",
          paragraphs: [
            "Jito's pool is described by the adapter as having the deepest liquidity, while Marinade's is described as good. That distinction matters most when you want a large instant exit or plan to use the token in other Solana apps. Liquidity can change, so treat the live staking quote as the source of truth.",
            "A liquid staking token can be useful beyond holding, but every extra app adds its own smart-contract and liquidity risk. Do not assume that an integration is risk-free just because the token itself is widely used.",
          ],
        },
        {
          heading: "5. A simple way to choose",
          paragraphs: [
            "If you want the lowest published protocol reward fee and a straightforward Marinade position, start with mSOL. If deeper exit liquidity and Jito's validator and MEV model matter more to you, look at JitoSOL. Neither is universally better, and the honest answer depends on the live numbers and your own exit plans.",
          ],
          bullets: [
            "Read the SOL-per-token rate from the live pool account.",
            "Compare reward fees, delayed exit fees, and instant exit bands.",
            "Check the liquidity depth you need for your position size.",
            "Sign the transaction only after the dashboard shows the full quote.",
          ],
        },
      ]}
      faqs={[
        {
          question: "Is JitoSOL always better than mSOL?",
          answer:
            "No. JitoSOL has deeper published liquidity, but Marinade's reward fee setting is lower. Which one is better depends on your position size, exit plans, and tolerance for provider-specific risk.",
        },
        {
          question: "Which one has a higher APY?",
          answer:
            "We do not answer that with a projected number. MuloCoin shows measured exchange rates and published fees, not APY estimates. Personal growth appears on /staking only after real deposits and daily snapshots exist.",
        },
        {
          question: "Are mSOL and JitoSOL the same as SOL?",
          answer:
            "No. They are liquid staking tokens that represent staked SOL. Their SOL value comes from the pool exchange rate, and their market price can move separately from that rate.",
        },
        {
          question: "Can I swap either token back to SOL?",
          answer:
            "Yes, through the staking dashboard's instant or delayed exit routes. The exact fee and expected SOL output are shown before your wallet signs the exit transaction.",
        },
        {
          question: "Where do the comparison numbers come from?",
          answer:
            "Exchange rates are read from on-chain stake pool accounts. Fee settings and liquidity labels come from the published provider configuration used by the staking adapters. Nothing here is simulated.",
        },
      ]}
      related={[
        { label: "How to stake SOL", href: "/learn/how-to-stake-sol" },
        { label: "Native vs liquid staking", href: "/learn/native-vs-liquid-staking-solana" },
        { label: "Staking rewards explained", href: "/learn/solana-staking-rewards-explained" },
        { label: "Real on-chain proof", href: "/proof" },
      ]}
    />
  );
}
