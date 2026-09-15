import Link from "next/link";
import { MULOCOIN } from "@/lib/mulocoin";
import { CopyButton } from "@/components/ui/CopyButton";

export default function NotFound() {
  return (
    <div className="text-center space-y-10 py-12 md:py-20">
      <div>
        <p className="text-[0.65rem] font-bold uppercase tracking-[0.35em] text-gold-strong">
          Error 404
        </p>
        <h1 className="mt-4 text-4xl md:text-6xl font-black leading-tight gold-gradient-text">
          THIS PAGE DOESN&apos;T EXIST
        </h1>
        <p className="mt-4 mx-auto max-w-xl text-sm md:text-base muted-text leading-relaxed">
          The link was mistyped, moved, or was sent by a non-official source.
          If someone shared this URL as &quot;MuloCoin&quot;, verify before you
          believe them — only one contract is real.
        </p>
      </div>

      <div className="mx-auto max-w-2xl rounded-2xl border border-emerald-500/30 bg-emerald-500/[0.06] px-6 py-5">
        <p className="text-[0.65rem] font-bold uppercase tracking-[0.35em] text-emerald-400 mb-2">
          The one official mint
        </p>
        <div className="flex flex-col sm:flex-row items-center justify-center gap-3">
          <code className="rounded-xl border border-white/10 bg-black/40 px-4 py-2 font-mono text-[0.68rem] text-emerald-300 break-all">
            {MULOCOIN.mint}
          </code>
          <CopyButton value={MULOCOIN.mint} label="Copy" />
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-center gap-3">
        <Link href="/" className="btn btn-gold px-7 py-3 text-xs font-black tracking-[0.25em]">
          BACK HOME
        </Link>
        <Link href="/trade" className="btn btn-outline px-7 py-3 text-xs font-black tracking-[0.25em]">
          TRADE $MULO
        </Link>
        <Link href="/verify" className="btn btn-outline px-7 py-3 text-xs font-black tracking-[0.25em]">
          VERIFY OFFICIAL
        </Link>
      </div>

      <p className="text-[0.65rem] muted-text">
        Suspected impersonation? Tell us on WhatsApp via the bubble — we
        publish reports so the community knows.
      </p>
    </div>
  );
}