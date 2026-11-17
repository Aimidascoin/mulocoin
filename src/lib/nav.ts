import {
  AnalyticsIcon,
  ChatIcon,
  ChartIcon,
  CreatorIcon,
  DownloadIcon,
  HomeIcon,
  InfoIcon,
  RocketIcon,
  SettingsIcon,
  ShieldIcon,
  StakeIcon,
  TokenomicsIcon,
  UsersIcon,
  VaultIcon,
  WalletIcon,
} from "@/components/ui/icons";

export interface NavItem {
  href: string;
  label: string;
  icon: (props: { className?: string }) => ReturnType<typeof HomeIcon>;
  badge?: string;
}

export const PRIMARY_NAV_ITEMS: NavItem[] = [
  { href: "/", label: "Home", icon: HomeIcon },
  { href: "/trade", label: "Trade", icon: ChartIcon },
  { href: "/staking", label: "Staking", icon: StakeIcon, badge: "New" },
  { href: "/muva#muva-trade", label: "MUVA", icon: VaultIcon, badge: "Live" },
  { href: "/rewards", label: "Rewards", icon: TokenomicsIcon, badge: "New" },
  { href: "/analytics", label: "Analytics", icon: AnalyticsIcon },
  { href: "/tokenomics", label: "Tokenomics", icon: TokenomicsIcon },
  { href: "/portfolio", label: "Portfolio", icon: WalletIcon },
];

export const RESOURCES_NAV_ITEMS: NavItem[] = [
  { href: "/community", label: "Community", icon: UsersIcon },
  { href: "/download", label: "Get the App", icon: DownloadIcon, badge: "Android" },
  { href: "/about", label: "About", icon: InfoIcon },
  { href: "/creator", label: "Creator", icon: CreatorIcon },
  { href: "/launch", label: "Launch", icon: RocketIcon, badge: "Game 2" },
  { href: "/status", label: "Data Status", icon: AnalyticsIcon },
  { href: "/trust-receipt", label: "Trust Receipt", icon: ShieldIcon },
  { href: "/contact", label: "Contact", icon: ChatIcon },
  { href: "/faq", label: "FAQ", icon: InfoIcon },
];

export const LEGAL_NAV_ITEMS: NavItem[] = [
  { href: "/risk-disclosure", label: "Risk Disclosure", icon: ShieldIcon },
  { href: "/rug-check", label: "Rug Check Guide", icon: ShieldIcon },
  { href: "/verify", label: "Verify Official", icon: ShieldIcon },
];

export const SETTINGS_NAV_ITEM: NavItem = {
  href: "/settings",
  label: "Settings",
  icon: SettingsIcon,
};

export const CREATOR_NAV_ITEM: NavItem = {
  href: "/creator",
  label: "Creator",
  icon: CreatorIcon,
};

export const ADMIN_NAV_ITEM: NavItem = {
  href: "/admin",
  label: "Admin",
  icon: SettingsIcon,
};

export const ALL_NAV_ITEMS: NavItem[] = [
  ...PRIMARY_NAV_ITEMS,
  ...RESOURCES_NAV_ITEMS,
  ...LEGAL_NAV_ITEMS,
  SETTINGS_NAV_ITEM,
];

export const NAV_ITEMS: NavItem[] = ALL_NAV_ITEMS;

export function isActive(pathname: string, href: string): boolean {
  const target = href.split("#")[0];
  return pathname === target || (target !== "/" && pathname.startsWith(target));
}

export function scrollToNavAnchor(href: string): boolean {
  const [path, hash] = href.split("#");
  if (!hash) return false;
  const el = document.getElementById(hash);
  if (!el || window.location.pathname !== path) return false;
  el.scrollIntoView({ behavior: "smooth", block: "start" });
  return true;
}