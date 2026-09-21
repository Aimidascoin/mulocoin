"use client";

import Link from "next/link";
import { PRIMARY_NAV_ITEMS, scrollToNavAnchor } from "@/lib/nav";

export function MobileNav({ pathname }: { pathname: string }) {
  return (
    <nav
      className="lg:hidden fixed bottom-0 inset-x-0 z-30 border-t border-white/8 bg-[#0a0a0c]/95 backdrop-blur-md"
      aria-label="Mobile navigation"
    >
      <div className="flex overflow-x-auto">
        {PRIMARY_NAV_ITEMS.map((item) => {
          const target = item.href.split("#")[0];
          const active =
            pathname === target ||
            (target !== "/" && pathname.startsWith(target));
          return (
            <Link
              key={item.href}
              href={item.href}
              onClick={(e) => {
                if (scrollToNavAnchor(item.href)) e.preventDefault();
              }}
              aria-current={active ? "page" : undefined}
              className={`flex min-w-[64px] flex-1 flex-col items-center gap-1 py-2.5 px-2 text-[0.6rem] font-semibold transition-colors ${
                active ? "text-gold-strong" : "text-muted hover:text-foreground"
              }`}
            >
              <item.icon className="h-5 w-5" />
              {item.label}
            </Link>
          );
        })}
      </div>
    </nav>
  );
}