"use client";

import Link from "next/link";
import {
  PRIMARY_NAV_ITEMS,
  RESOURCES_NAV_ITEMS,
  LEGAL_NAV_ITEMS,
  SETTINGS_NAV_ITEM,
  ADMIN_NAV_ITEM,
  isActive,
  scrollToNavAnchor,
} from "@/lib/nav";
import { Badge } from "@/components/ui/Badge";
import { TokenLogo } from "@/components/ui/TokenLogo";

function NavLink({
  item,
  pathname,
}: {
  item: { href: string; label: string; icon: (p: { className?: string }) => React.ReactNode; badge?: string };
  pathname: string;
}) {
  const active = isActive(pathname, item.href);
  return (
    <Link
      href={item.href}
      onClick={(e) => {
        if (scrollToNavAnchor(item.href)) e.preventDefault();
      }}
      aria-current={active ? "page" : undefined}
      className={`flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold transition-colors ${
        active
          ? "bg-[rgba(212,175,55,0.12)] text-gold-strong border border-gold/30"
          : "text-muted border border-transparent hover:text-foreground hover:bg-white/5"
      }`}
    >
      <item.icon className="h-[18px] w-[18px]" />
      {item.label}
      {item.badge && (
        <span className="ml-auto">
          <Badge variant={item.badge === "Live" ? "green" : "gold"}>{item.badge}</Badge>
        </span>
      )}
    </Link>
  );
}

export function Sidebar({ pathname }: { pathname: string }) {
  return (
    <aside className="hidden lg:flex lg:flex-col w-60 shrink-0 border-r border-white/5 bg-[#0a0a0c]/75 sticky top-0 h-screen px-4 py-6 overflow-y-auto">
      <Link href="/" className="flex items-center gap-2.5 px-2 mb-8">
        <TokenLogo size={40} />
        <div className="leading-tight">
          <div className="font-bold tracking-wide text-lg gold-gradient-text">
            MULOCOIN
          </div>
          <div className="text-[0.58rem] tracking-[0.32em] muted-text">
            ON SOLANA
          </div>
        </div>
      </Link>

      <nav className="flex-1 space-y-5" aria-label="Main navigation">
        <div>
          <p className="px-3 mb-1.5 text-[0.6rem] font-semibold uppercase tracking-[0.18em] muted-text">
            Main
          </p>
          <div className="space-y-0.5">
            {PRIMARY_NAV_ITEMS.map((item) => (
              <NavLink key={item.href} item={item} pathname={pathname} />
            ))}
          </div>
        </div>

        <div>
          <p className="px-3 mb-1.5 text-[0.6rem] font-semibold uppercase tracking-[0.18em] muted-text">
            Resources
          </p>
          <div className="space-y-0.5">
            {RESOURCES_NAV_ITEMS.map((item) => (
              <NavLink key={item.href} item={item} pathname={pathname} />
            ))}
          </div>
        </div>

        <div>
          <p className="px-3 mb-1.5 text-[0.6rem] font-semibold uppercase tracking-[0.18em] muted-text">
            Legal
          </p>
          <div className="space-y-0.5">
            {LEGAL_NAV_ITEMS.map((item) => (
              <NavLink key={item.href} item={item} pathname={pathname} />
            ))}
          </div>
        </div>

        <div className="border-t border-white/5 pt-4 space-y-0.5">
          <NavLink item={SETTINGS_NAV_ITEM} pathname={pathname} />
          <NavLink item={ADMIN_NAV_ITEM} pathname={pathname} />
        </div>
      </nav>

      <div className="pt-4 mt-4 border-t border-white/5 space-y-3">
        <Badge variant="green" pulse>
          Solana Mainnet
        </Badge>
        <p className="text-[0.62rem] muted-text leading-relaxed">
          $MULO live data sourced from verified Solana RPC. Unverified values are
          shown as unavailable.
        </p>
      </div>
    </aside>
  );
}
