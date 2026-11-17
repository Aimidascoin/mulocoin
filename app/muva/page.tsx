import type { Metadata } from "next";
import { buildPageMetadata } from "@/lib/seo";
import { MuvaPageClient } from "@/components/muva/MuvaPageClient";
import { DBC_PROGRAM_ID } from "@/lib/constants";

export const metadata: Metadata = buildPageMetadata({
  title: "MUVA — Mulo Vault | MuloCoin",
  description:
    "Mulo Vault (MUVA) is MuloCoin's treasury and ecosystem token. Buy and sell MUVA on the live Meteora DBC bonding curve with automatic DAMM migration.",
  path: "/muva",

});

export default function MuvaPage() {
  return (
    <div className="space-y-12 md:space-y-16">
      <MuvaPageClient />
      <p className="text-center text-[0.65rem] muted-text uppercase tracking-widest font-mono">
        program {DBC_PROGRAM_ID.slice(0, 8)}…{DBC_PROGRAM_ID.slice(-6)} · mainnet-beta
      </p>
    </div>
  );
}