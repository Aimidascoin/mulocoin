import type { Metadata } from "next";
import { buildPageMetadata } from "@/lib/seo";
import { AdminPageClient } from "@/components/admin/AdminPageClient";

export const metadata: Metadata = buildPageMetadata({
  title: "Admin",
  description: "MuloCoin creator admin panel with wallet-verified access.",
  path: "/admin",
  noindex: true,
});

export default function AdminPage() {
  return <AdminPageClient />;
}
