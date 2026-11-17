import type { Metadata } from "next";
import { buildPageMetadata } from "@/lib/seo";
import { SettingsPageClient } from "@/components/settings/SettingsPageClient";

export const metadata: Metadata = buildPageMetadata({
  title: "Settings",
  description: "MuloCoin dashboard settings.",
  path: "/settings",
  noindex: true,
});

export default function SettingsPage() {
  return <SettingsPageClient />;
}
