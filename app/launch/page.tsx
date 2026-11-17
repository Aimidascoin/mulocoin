import type { Metadata } from "next";
import { buildPageMetadata } from "@/lib/seo";
import { LaunchPageClient } from "@/components/launch/LaunchPageClient";
import { DBC_PROGRAM_ID } from "@/lib/constants";

export const metadata: Metadata = buildPageMetadata({
  title: "Launch — Game 2 | MuloCoin",
  description:
    "MuloCoin Game 2: launch a community token on Meteora's Dynamic Bonding Curve (DBC) with anti-sniper fees and automatic migration to DAMM v2.",
  path: "/launch",

});

export default function LaunchPage() {
  return (
    <div className="space-y-12 md:space-y-16">
      <section className="text-center max-w-3xl mx-auto">
        <p className="text-[0.65rem] font-bold uppercase tracking-[0.35em] text-gold-strong">
          Game 2 · Meteora DBC
        </p>
        <h1 className="mt-5 text-4xl md:text-5xl font-black leading-tight gold-gradient-text">
          LAUNCH A TOKEN
        </h1>
        <p className="mt-4 text-sm md:text-base muted-text leading-relaxed max-w-2xl mx-auto">
          Create a fair-launch pool configuration on the{" "}
          <span className="text-foreground font-semibold">
            Meteora Dynamic Bonding Curve
          </span>
          . Anti-sniper fees, automatic DAMM v2 migration at a fixed SOL
          threshold, and a permanent LP lock.
        </p>
        <p className="mt-3 text-[0.65rem] muted-text uppercase tracking-widest font-mono">
          program {DBC_PROGRAM_ID.slice(0, 8)}…{DBC_PROGRAM_ID.slice(-6)} · mainnet-beta
        </p>
      </section>

      <LaunchPageClient />
    </div>
  );
}