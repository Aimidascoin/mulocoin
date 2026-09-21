"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import {
  LEGAL_NAV_ITEMS,
  PRIMARY_NAV_ITEMS,
  RESOURCES_NAV_ITEMS,
  SETTINGS_NAV_ITEM,
  isActive,
  scrollToNavAnchor,
  type NavItem,
} from "@/lib/nav";
import { Badge } from "@/components/ui/Badge";
import { TokenLogo } from "@/components/ui/TokenLogo";
import { CloseIcon, MenuIcon } from "@/components/ui/icons";
import { DownloadAppButton } from "@/components/dashboard/DownloadAppButton";
import { MULOCOIN } from "@/lib/mulocoin";

function MobileMenuLink({
  item,
  pathname,
  onNavigate,
}: {
  item: NavItem;
  pathname: string;
  onNavigate: () => void;
}) {
  const active = isActive(pathname, item.href);
  return (
    <Link
      href={item.href}
      onClick={(e) => {
        if (scrollToNavAnchor(item.href)) e.preventDefault();
        onNavigate();
      }}
      aria-current={active ? "page" : undefined}
      className={`flex items-center justify-between gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold transition-colors ${
        active
          ? "bg-[rgba(212,175,55,0.12)] text-gold-strong border border-gold/30"
          : "text-muted border border-transparent hover:text-foreground hover:bg-white/5"
      }`}
    >
      <span className="flex items-center gap-3">
        <item.icon className="h-[18px] w-[18px]" />
        {item.label}
      </span>
      {item.badge && (
        <Badge variant={item.badge === "Live" ? "green" : "gold"}>
          {item.badge}
        </Badge>
      )}
    </Link>
  );
}

function MenuGroup({
  title,
  items,
  pathname,
  onNavigate,
}: {
  title: string;
  items: NavItem[];
  pathname: string;
  onNavigate: () => void;
}) {
  return (
    <div>
      <p className="px-3 mb-1.5 text-[0.6rem] font-semibold uppercase tracking-[0.18em] muted-text">
        {title}
      </p>
      <div className="space-y-0.5">
        {items.map((item) => (
          <MobileMenuLink
            key={item.href}
            item={item}
            pathname={pathname}
            onNavigate={onNavigate}
          />
        ))}
      </div>
    </div>
  );
}

export function MobileMenu({ pathname }: { pathname: string }) {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    document.body.style.overflow = "hidden";
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") setOpen(false);
    }
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = "";
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  const close = () => setOpen(false);

  return (
    <div className="lg:hidden">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-label={open ? "Close menu" : "Open menu"}
        aria-expanded={open}
        aria-controls="mobile-menu-drawer"
        className="flex items-center justify-center h-9 w-9 rounded-lg border border-white/10 bg-white/5 text-muted hover:text-foreground hover:border-white/20 transition-colors"
      >
        {open ? <CloseIcon className="h-5 w-5" /> : <MenuIcon className="h-5 w-5" />}
      </button>

      {open &&
        createPortal(
          <div
            id="mobile-menu-drawer"
            className="fixed inset-0 z-50 lg:hidden"
            role="dialog"
            aria-modal="true"
            aria-label="Site menu"
          >
            <div
              className="absolute inset-0 bg-black/70 backdrop-blur-sm"
              onClick={close}
              aria-hidden
            />
            <div className="absolute inset-y-0 right-0 w-[min(21rem,85vw)] overflow-y-auto border-l border-white/10 bg-[#0a0a0c] px-4 py-5">
              <div className="flex items-center justify-between mb-6">
                <Link href="/" onClick={close} className="flex items-center gap-2.5">
                  <TokenLogo size={36} />
                  <div className="leading-tight">
                    <div className="font-bold tracking-wide text-lg gold-gradient-text">
                      MULOCOIN
                    </div>
                    <div className="text-[0.55rem] tracking-[0.3em] muted-text">
                      ON SOLANA
                    </div>
                  </div>
                </Link>
                <button
                  type="button"
                  onClick={close}
                  aria-label="Close menu"
                  className="flex items-center justify-center h-9 w-9 rounded-lg border border-white/10 bg-white/5 text-muted hover:text-foreground hover:border-white/20 transition-colors"
                >
                  <CloseIcon className="h-5 w-5" />
                </button>
              </div>

              <nav className="space-y-5" aria-label="Mobile menu navigation">
                <DownloadAppButton size="md" fullWidth label="Download App" />
                <MenuGroup
                  title="Main"
                  items={PRIMARY_NAV_ITEMS}
                  pathname={pathname}
                  onNavigate={close}
                />
                <MenuGroup
                  title="Resources"
                  items={RESOURCES_NAV_ITEMS}
                  pathname={pathname}
                  onNavigate={close}
                />
                <MenuGroup
                  title="Legal"
                  items={LEGAL_NAV_ITEMS}
                  pathname={pathname}
                  onNavigate={close}
                />
                <div className="border-t border-white/5 pt-4">
                  <MobileMenuLink
                    item={SETTINGS_NAV_ITEM}
                    pathname={pathname}
                    onNavigate={close}
                  />
                </div>
              </nav>

              <div className="pt-4 mt-4 border-t border-white/5 space-y-3">
                <Link
                  href="/verify"
                  onClick={close}
                  className="block rounded-xl border border-emerald-500/25 bg-emerald-500/[0.05] px-3 py-2.5 transition-colors hover:border-emerald-500/50"
                >
                  <p className="text-[0.58rem] font-bold uppercase tracking-[0.18em] text-emerald-400">
                    Official mint
                  </p>
                  <p className="mt-1 break-all font-mono text-[0.55rem] text-foreground/80 leading-relaxed">
                    {MULOCOIN.mint}
                  </p>
                  <p className="mt-1 text-[0.58rem] text-emerald-400">
                    Verify official sources →
                  </p>
                </Link>
                <Badge variant="green" pulse>
                  Solana Mainnet
                </Badge>
                <p className="text-[0.62rem] muted-text leading-relaxed">
                  $MULO live data sourced from verified Solana RPC. Unverified values
                  are shown as unavailable.
                </p>
              </div>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
}