import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Keep file tracing inside this repo even when a parent directory has its
  // own package-lock.json (otherwise Next emits a noisy warning on `start`).
  outputFileTracingRoot: __dirname,
  serverExternalPackages: ["@resvg/resvg-js"],
  images: {
    unoptimized: true,
  },
  async headers() {
    return [
      // No blanket Cache-Control here: a global `no-store` on `/:path*`
      // overrode Next's per-route CDN headers and forced every page and API
      // hit to invoke a serverless function, which is what burned the
      // Vercel Fluid CPU allowance. Next now sets the right header per route
      // (static pages get a long s-maxage, dynamic routes stay no-store),
      // and read-only API routes opt into `cdnCacheHeaders()` themselves.
      {
        source: "/_next/static/:path*",
        headers: [
          {
            key: "Cache-Control",
            value: "public, max-age=31536000, immutable",
          },
        ],
      },
      {
        source: "/downloads/:path*",
        headers: [
          {
            key: "Content-Type",
            value: "application/vnd.android.package-archive",
          },
          {
            key: "Content-Disposition",
            value: "attachment",
          },
          {
            key: "Cache-Control",
            value: "public, max-age=3600, stale-while-revalidate=86400",
          },
        ],
      },
      {
        source: "/branding/:path*",
        headers: [
          {
            key: "Cache-Control",
            value: "public, max-age=86400, stale-while-revalidate=86400",
          },
        ],
      },
    ];
  },
};

export default nextConfig;