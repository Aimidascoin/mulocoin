"use client";

import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { Sidebar } from "@/components/dashboard/Sidebar";
import { Header } from "@/components/dashboard/Header";
import { LiveOnChainStrip } from "@/components/dashboard/LiveOnChainStrip";
import { MobileNav } from "@/components/dashboard/MobileNav";
import { Footer } from "@/components/dashboard/Footer";
import { WhatsAppChatButton } from "@/components/ui/WhatsAppChatButton";

export function DashboardShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();

  return (
    <div className="min-h-screen flex">
      <Sidebar pathname={pathname} />
      <div className="flex-1 flex flex-col min-w-0">
        <Header />
        <main className="flex-1 px-4 md:px-8 py-5 md:py-6 pb-24 lg:pb-6">
          <div className="max-w-7xl mx-auto w-full">{children}</div>
        </main>
        <LiveOnChainStrip />
        <Footer />
        <MobileNav pathname={pathname} />
        <WhatsAppChatButton />
      </div>
    </div>
  );
}