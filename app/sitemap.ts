import type { MetadataRoute } from "next";

const BASE = process.env.NEXT_PUBLIC_SITE_URL || "https://www.mulocoin.online";

const PAGES: {
  path: string;
  priority: number;
  changeFrequency: MetadataRoute.Sitemap[number]["changeFrequency"];
}[] = [
  { path: "/", priority: 1.0, changeFrequency: "hourly" },
  { path: "/trade", priority: 0.9, changeFrequency: "daily" },
  { path: "/trust-receipt", priority: 0.9, changeFrequency: "daily" },
  { path: "/rug-check", priority: 0.9, changeFrequency: "weekly" },
  { path: "/verify", priority: 0.9, changeFrequency: "weekly" },
  { path: "/analytics", priority: 0.8, changeFrequency: "daily" },
  { path: "/tokenomics", priority: 0.8, changeFrequency: "weekly" },
  { path: "/muva", priority: 0.7, changeFrequency: "weekly" },
  { path: "/rewards", priority: 0.8, changeFrequency: "weekly" },
  { path: "/community", priority: 0.7, changeFrequency: "weekly" },
  { path: "/creator", priority: 0.7, changeFrequency: "monthly" },
  { path: "/download", priority: 0.6, changeFrequency: "monthly" },
  { path: "/launch", priority: 0.7, changeFrequency: "weekly" },
  { path: "/about", priority: 0.7, changeFrequency: "monthly" },
  { path: "/contact", priority: 0.7, changeFrequency: "monthly" },
  { path: "/faq", priority: 0.7, changeFrequency: "weekly" },
  { path: "/terms", priority: 0.3, changeFrequency: "yearly" },
  { path: "/privacy", priority: 0.3, changeFrequency: "yearly" },
  { path: "/status", priority: 0.5, changeFrequency: "daily" },
  { path: "/risk-disclosure", priority: 0.4, changeFrequency: "yearly" },
];

export default function sitemap(): MetadataRoute.Sitemap {
  return PAGES.map(({ path, priority, changeFrequency }) => ({
    url: `${BASE}${path}`,
    lastModified: new Date(),
    changeFrequency,
    priority,
  }));
}