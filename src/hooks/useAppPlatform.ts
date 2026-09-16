"use client";

import { useSyncExternalStore } from "react";
import { APP_UA_MARKER, type AppPlatform } from "@/lib/appDownload";

let cachedPlatform: AppPlatform | null = null;

function detectPlatform(): AppPlatform {
  if (cachedPlatform) return cachedPlatform;

  const ua = navigator.userAgent || "";
  if (ua.includes(APP_UA_MARKER)) {
    cachedPlatform = "in-app";
  } else if (/Android/i.test(ua)) {
    cachedPlatform = "android";
  } else if (
    /iPhone|iPad|iPod/i.test(ua) ||
    (/Macintosh/i.test(ua) && navigator.maxTouchPoints > 1)
  ) {
    cachedPlatform = "ios";
  } else {
    cachedPlatform = "other";
  }
  return cachedPlatform;
}

function subscribe() {
  return () => {};
}

/**
 * Resolves the visitor's platform. Hydration-safe: the server and the initial
 * client render both report "other" (no markup mismatch), then the client
 * re-renders with the real platform after hydration.
 */
export function useAppPlatform(): AppPlatform {
  return useSyncExternalStore(subscribe, detectPlatform, () => "other");
}