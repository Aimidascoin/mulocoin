import {
  AnalyticsIcon,
  ChartIcon,
  CreatorIcon,
  HomeIcon,
  InfoIcon,
  RocketIcon,
  SettingsIcon,
  ShieldIcon,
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
  { href: "/portfolio", label: "Portfolio", icon: WalletIcon },
  { href: "/analytics", label: "Analytics", icon: AnalyticsIcon },
];

export const RESOURCES_NAV_ITEMS: NavItem[] = [
  { href: "/muva", label: "MUVA", icon: VaultIcon, badge: "Live" },
  { href: "/launch", label: "Launch", icon: RocketIcon, badge: "Game 2" },
  { href: "/tokenomics", label: "Tokenomics", icon: TokenomicsIcon },
  { href: "/about", label: "About", icon: InfoIcon },
  { href: "/community", label: "Community", icon: UsersIcon },
  { href: "/creator", label: "Creator", icon: CreatorIcon },
];

export const LEGAL_NAV_ITEMS: NavItem[] = [
  { href: "/risk-disclosure", label: "Risk Disclosure", icon: ShieldIcon },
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
  return pathname === href || (href !== "/" && pathname.startsWith(href));
}