import type { MetadataRoute } from "next";

const BASE = (
  process.env.NEXT_PUBLIC_SITE_URL || "https://www.mulocoin.online"
).replace(/\/+$/, "");

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: "*",
        allow: "/",
        disallow: ["/admin", "/creator", "/settings", "/portfolio", "/api/"],
      },
    ],
    sitemap: `${BASE}/sitemap.xml`,
  };
}
