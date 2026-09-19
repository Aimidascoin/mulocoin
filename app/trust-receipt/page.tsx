import type { Metadata } from "next";
import { TrustReceipt } from "@/components/trust-receipt/TrustReceipt";
import { VerifiedStatusStrip } from "@/components/site/VerifiedStatusStrip";
import { fetchVerifiedSnapshot } from "@/services/site/verified";
import { MULOCOIN } from "@/lib/mulocoin";
import { WhatsAppIcon } from "@/components/ui/icons";

export const metadata: Metadata = {
  title: "MuloCoin Trust Receipt — Verified On-Chain",
  description:
    "A live trust receipt for MuloCoin ($MULO): RugCheck risk score, mint & freeze authority, holder concentration, bonding-curve liquidity and circulating supply — every check linked to its on-chain source.",
};

export const dynamic = "force-dynamic";

export default async function TrustReceiptPage() {
  const snapshot = await fetchVerifiedSnapshot();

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
      <div className="space-y-4">
        <VerifiedStatusStrip />
        <TrustReceipt seed={snapshot} />
      </div>

      <section className="rounded-2xl border border-emerald-500/20 bg-emerald-500/[0.05] px-6 md:px-10 py-10 text-center">
        <p className="text-[0.65rem] font-bold uppercase tracking-[0.35em] text-gold-strong mb-3">
          One check still shaking?
        </p>
        <h3 className="text-2xl md:text-3xl font-black uppercase tracking-wide text-white leading-tight">
          Ask us directly on WhatsApp
        </h3>
        <p className="mt-3 text-sm muted-text leading-relaxed max-w-2xl mx-auto">
          A real human on the MuloCoin team will walk you through any line of
          this receipt and link the on-chain source for it.
        </p>
        <a
          href={`https://wa.me/27712836773?text=${encodeURIComponent(
            "Hi MuloCoin team — I'm looking at the trust receipt for $MULO. Can you walk me through one of the checks?"
          )}`}
          target="_blank"
          rel="noopener noreferrer"
          className="mt-6 inline-flex items-center gap-3 rounded-full bg-[#25D366] px-10 py-3.5 text-sm font-black tracking-widest text-white shadow-lg shadow-emerald-900/40 transition-colors hover:bg-[#1ebe5b]"
        >
          <WhatsAppIcon className="h-5 w-5" />
          ASK US ON WHATSAPP
        </a>
      </section>
    </div>
  );
}