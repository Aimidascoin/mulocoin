import type { Metadata } from "next";
import { TrustReceipt } from "@/components/trust-receipt/TrustReceipt";
import { MULOCOIN } from "@/lib/mulocoin";

export const metadata: Metadata = {
  title: "MuloCoin Trust Receipt — Verified On-Chain",
  description:
    "A live trust receipt for MuloCoin ($MULO): RugCheck risk score, mint & freeze authority, holder concentration, bonding-curve liquidity and circulating supply — every check linked to its on-chain source.",
};

export default function TrustReceiptPage() {
  return (
    <div className="space-y-10 md:space-y-14">
      <section className="text-center max-w-2xl mx-auto">
        <p className="text-[0.65rem] font-bold uppercase tracking-[0.35em] text-gold-strong">
          Trust Receipt
        </p>
        <h1 className="mt-5 text-4xl md:text-5xl font-black leading-tight gold-gradient-text">
          PROOF, NOT CLAIMS
        </h1>
        <p className="mt-4 text-sm md:text-base muted-text leading-relaxed max-w-xl mx-auto">
          One live snapshot of everything checked about {MULOCOIN.name} ({" "}
          {MULOCOIN.symbol}) on the Solana blockchain — generated in real time,
          ready to screenshot and share.
        </p>
      </section>
      <TrustReceipt />
    </div>
  );
}