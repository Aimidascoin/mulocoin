import type { Metadata } from "next";
import { RewardsSection } from "@/components/rewards/RewardsSection";

export const metadata: Metadata = {
  title: "Rewards — MuloCoin",
  description:
    "Earn MULO points for backing the curve before graduation. Points convert to MULO from the treasury after graduation.",
};

export default function RewardsPage() {
  return (
    <div className="space-y-8 md:space-y-12">
      <RewardsSection />
      <p className="text-center text-[0.65rem] muted-text uppercase tracking-widest font-mono">
        points now · mulo after graduation · no yield · no mining
      </p>
    </div>
  );
}
