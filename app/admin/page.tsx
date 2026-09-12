import type { Metadata } from "next";
import { AdminPageClient } from "@/components/admin/AdminPageClient";

export const metadata: Metadata = {
  title: "Admin",
  description: "MuloCoin creator admin panel with wallet-verified access.",
};

export default function AdminPage() {
  return <AdminPageClient />;
}
