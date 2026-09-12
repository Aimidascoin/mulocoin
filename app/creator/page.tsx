import type { Metadata } from "next";
import { CreatorPageClient } from "@/components/creator/CreatorPageClient";

export const metadata: Metadata = {
  title: "Creator",
  description: "MuloCoin creator earnings and vault.",
};

export default function CreatorPage() {
  return <CreatorPageClient />;
}
