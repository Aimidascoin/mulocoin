import type { Metadata } from "next";

export const SITE_URL = (
  process.env.NEXT_PUBLIC_SITE_URL || "https://www.mulocoin.online"
).replace(/\/+$/, "");

export const SITE_NAME = "MuloCoin";

export const DEFAULT_OG_IMAGE = "/og-image.png";

export function absoluteUrl(path = "/"): string {
  if (!path || path === "/") return `${SITE_URL}/`;
  const normalized = path.startsWith("/") ? path : `/${path}`;
  return `${SITE_URL}${normalized}`;
}

export function isValidUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return url.protocol === "http:" || url.protocol === "https:";
  } catch {
    return false;
  }
}

export interface PageMetadataOptions {
  title: string;
  description: string;
  path?: string;
  noindex?: boolean;
  ogImage?: string;
  keywords?: string[];
}

export function buildPageMetadata({
  title,
  description,
  path = "/",
  noindex = false,
  ogImage = DEFAULT_OG_IMAGE,
  keywords,
}: PageMetadataOptions): Metadata {
  return {
    title,
    description,
    ...(keywords ? { keywords } : {}),
    alternates: {
      canonical: path === "/" ? `${SITE_URL}/` : path,
    },
    openGraph: {
      title,
      description,
      url: path === "/" ? `${SITE_URL}/` : path,
      type: "website",
      siteName: SITE_NAME,
      locale: "en_US",
      images: [
        {
          url: ogImage,
          width: 1200,
          height: 630,
          alt: `${SITE_NAME} – ${title}`,
        },
      ],
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: [ogImage],
    },
    robots: noindex
      ? {
          index: false,
          follow: false,
          nocache: true,
          googleBot: {
            index: false,
            follow: false,
          },
        }
      : {
          index: true,
          follow: true,
        },
  };
}
