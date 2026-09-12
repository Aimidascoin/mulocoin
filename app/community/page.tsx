import type { Metadata } from "next";
import { CommunityPageClient } from "@/components/community/CommunityPageClient";

export const metadata: Metadata = {
  title: "Community",
  description: "MuloCoin community hub.",
};

export default function CommunityPage() {
  return <CommunityPageClient />;
}