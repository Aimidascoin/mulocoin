import type { MetadataRoute } from "next";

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
  "/learn/how-to-stake-sol",
  "/learn/msol-vs-jitosol",
  "/learn/native-vs-liquid-staking-solana",
  "/learn/is-staking-sol-safe",
  "/learn/solana-staking-rewards-explained",
];

export default function sitemap(): MetadataRoute.Sitemap {
  return INDEXABLE_PATHS.map((path) => ({
    url: path === "/" ? `${BASE}/` : `${BASE}${path}`,
  }));
}
