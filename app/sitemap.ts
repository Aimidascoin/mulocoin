import type { MetadataRoute } from "next";
import { LEARNING_GUIDES, LEARNING_MODIFIED_AT } from "@/lib/learning-guides";

const BASE = (
  process.env.NEXT_PUBLIC_SITE_URL || "https://www.mulocoin.online"
).replace(/\/+$/, "");

const INDEXABLE_PATHS = [
  "/",
  "/trade",
  "/staking",
  "/proof",
  "/trust-receipt",
  "/rug-check",
  "/verify",
  "/analytics",
  "/tokenomics",
  "/muva",
  "/rewards",
  "/community",
  "/download",
  "/launch",
  "/about",
  "/contact",
  "/faq",
  "/terms",
  "/privacy",
  "/status",
  "/risk-disclosure",
  "/learn",
  ...LEARNING_GUIDES.map((guide) => guide.path),
];

// Only mark pages whose content actually changed today. An invented lastmod is
// worse than none: it makes a stale page look fresh to a crawler.
const SITE_UPDATED_AT = "2026-11-21T00:00:00Z";
const LAST_MODIFIED: Record<string, string> = {
  "/staking": SITE_UPDATED_AT,
  "/proof": SITE_UPDATED_AT,
  "/learn": LEARNING_MODIFIED_AT,
  ...Object.fromEntries(
    LEARNING_GUIDES.map((guide) => [guide.path, LEARNING_MODIFIED_AT])
  ),
};

export default function sitemap(): MetadataRoute.Sitemap {
  return INDEXABLE_PATHS.map((path) => {
    const lastModified = LAST_MODIFIED[path];
    return {
      url: path === "/" ? `${BASE}/` : `${BASE}${path}`,
      ...(lastModified ? { lastModified: new Date(lastModified) } : {}),
    };
  });
}
