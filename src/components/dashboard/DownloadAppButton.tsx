"use client";

import Link from "next/link";
import {
  ANDROID_APK_FILENAME,
  ANDROID_APK_PATH,
} from "@/lib/appDownload";
import { useAppPlatform } from "@/hooks/useAppPlatform";
import { AndroidIcon, DownloadIcon } from "@/components/ui/icons";

type Size = "sm" | "md" | "lg";

interface DownloadAppButtonProps {
  size?: Size;
  variant?: "gold" | "ghost";
  className?: string;
  label?: string;
  /** Stretch to the full width of the container (used in the mobile drawer). */
  fullWidth?: boolean;
  /** Also show a secondary link on non-Android devices. Default: Android only. */
  showOnAllPlatforms?: boolean;
}

const SIZES: Record<Size, string> = {
  sm: "px-3 py-1.5 text-[0.65rem]",
  md: "px-4 py-2 text-xs",
  lg: "px-7 py-3 text-sm",
};

/**
 * Prominent "Download App" call to action that serves the signed Android APK.
 * Renders only on Android browsers and hides itself when the site is already
 * running inside the MuloCoin app, so it never asks an app user to install the app.
 */
export function DownloadAppButton({
  size = "md",
  variant = "gold",
  className = "",
  label = "Download App",
  fullWidth = false,
  showOnAllPlatforms = false,
}: DownloadAppButtonProps) {
  const platform = useAppPlatform();

  if (platform === "in-app") return null;

  const isAndroid = platform === "android";
  if (!isAndroid && !showOnAllPlatforms) return null;

  const variantClass = isAndroid
    ? variant === "gold"
      ? "btn-gold"
      : "btn-ghost"
    : "btn-ghost";

  return (
    <a
      href={ANDROID_APK_PATH}
      download={ANDROID_APK_FILENAME}
      className={`btn ${variantClass} ${SIZES[size]} inline-flex items-center justify-center gap-2 font-black tracking-[0.2em] ${
        fullWidth ? "w-full" : ""
      } ${className}`}
      aria-label="Download the MuloCoin Android app (APK)"
    >
      {isAndroid ? (
        <AndroidIcon className="h-4 w-4" />
      ) : (
        <DownloadIcon className="h-4 w-4" />
      )}
      {label}
    </a>
  );
}

/** Small "or open the web app" hint shown next to the download CTA. */
export function DownloadAppHint() {
  const platform = useAppPlatform();
  if (platform === "in-app") return null;

  if (platform === "ios") {
    return (
      <p className="text-[0.68rem] muted-text">
        The MuloCoin app is Android-only for now. On iPhone, add this site to your
        home screen to get the app experience.
      </p>
    );
  }

  if (platform === "other") {
    return (
      <p className="text-[0.68rem] muted-text">
        Scan from an Android phone, or download the APK directly below.
      </p>
    );
  }

  return null;
}

/** Inline text link to the dedicated download page. */
export function DownloadPageLink({ className = "" }: { className?: string }) {
  return (
    <Link
      href="/download"
      className={`inline-flex items-center gap-1.5 font-semibold hover:text-gold-strong transition-colors ${className}`}
    >
      <DownloadIcon className="h-3.5 w-3.5" />
      Get the app
    </Link>
  );
}
